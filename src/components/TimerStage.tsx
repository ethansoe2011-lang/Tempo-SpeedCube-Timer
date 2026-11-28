import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { EventId, Penalty, Settings, Solve } from '../lib/types';
import { averageOf, fmt } from '../lib/stats';
import { eventLabel } from '../lib/scramble';
import { cubeSizeForEvent } from '../lib/cube';
import { allowScreenSleep, keepScreenAwake } from '../lib/wakeLock';
import { RefreshIcon } from './Icons';
import CubePreview from './CubePreview';

export type Phase = 'idle' | 'inspecting' | 'holding' | 'ready' | 'running';

const INSPECTION_MS = 15000;
const STOP_GUARD_MS = 250;
/** Where the scramble preview was last dragged to, in stage pixels. */
const DOCK_POS_KEY = 'tempo.preview.pos.v1';

type DockPos = { x: number; y: number };

const clampWithin = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(0, max));

function readDockPos(): DockPos | null {
  try {
    const raw = localStorage.getItem(DOCK_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DockPos>;
    return typeof parsed.x === 'number' && typeof parsed.y === 'number' ? { x: parsed.x, y: parsed.y } : null;
  } catch {
    return null;
  }
}

/** Phones buzz when the timer arms and when it stops; other devices ignore this. */
const haptic = (ms: number) => {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
};

interface Props {
  eventId: EventId;
  scramble: string;
  /** True while the random-state generator is still producing the next scramble. */
  scramblePending: boolean;
  /** Null until the shown scramble has a source; a fallback scramble is labelled as one. */
  scrambleSource: 'random-state' | 'random-move' | null;
  solves: Solve[];
  settings: Settings;
  enabled: boolean;
  onSolve: (time: number, penalty: Penalty) => void;
  onNewScramble: () => void;
  onPhaseChange?: (phase: Phase) => void;
}

export default function TimerStage({
  eventId,
  scramble,
  scramblePending,
  scrambleSource,
  solves,
  settings,
  enabled,
  onSolve,
  onNewScramble,
  onPhaseChange,
}: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [display, setDisplay] = useState(0);
  const [inspection, setInspection] = useState(0);
  const [dockPos, setDockPos] = useState<DockPos | null>(readDockPos);

  const stageRef = useRef<HTMLElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; dx: number; dy: number } | null>(null);
  const dockMoved = dockPos !== null;

  const phaseRef = useRef<Phase>('idle');
  const startAt = useRef(0);
  const holdTimer = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const inspRafRef = useRef<number | null>(null);
  const inspStart = useRef(0);
  const inspActive = useRef(false);
  const inspPenalty = useRef<Penalty>(0);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const solveRef = useRef(onSolve);
  solveRef.current = onSolve;

  const setP = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  // The app holds a freshly generated scramble until the timer is idle again.
  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  // A phone must not dim halfway through an armed or running solve.
  useEffect(() => {
    if (phase === 'idle') allowScreenSleep();
    else keepScreenAwake();
  }, [phase]);

  useEffect(() => allowScreenSleep, []);

  const clearHold = useCallback(() => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopInspectionLoop = useCallback(() => {
    if (inspRafRef.current !== null) {
      cancelAnimationFrame(inspRafRef.current);
      inspRafRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    clearHold();

    let penalty: Penalty = 0;
    if (inspActive.current) {
      const elapsed = performance.now() - inspStart.current;
      if (elapsed >= INSPECTION_MS) penalty = 'dnf';
      else if (elapsed >= 12000) penalty = 2;
      inspPenalty.current = penalty;
      inspActive.current = false;
      stopInspectionLoop();
      setInspection(0);
    }

    startAt.current = performance.now();
    setDisplay(0);
    setP('running');
    stopRaf();

    const tick = () => {
      setDisplay(performance.now() - startAt.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [clearHold, setP, stopInspectionLoop, stopRaf]);

  const stop = useCallback(() => {
    const elapsed = performance.now() - startAt.current;
    stopRaf();
    setDisplay(elapsed);
    setP('idle');
    haptic(12);

    const penalty = inspPenalty.current;
    inspPenalty.current = 0;
    solveRef.current(elapsed, penalty);
  }, [setP, stopRaf]);

  const beginInspection = useCallback(() => {
    inspActive.current = true;
    inspStart.current = performance.now();
    inspPenalty.current = 0;
    setInspection(0);
    setP('inspecting');
    stopInspectionLoop();

    const tick = () => {
      if (!inspActive.current) return;
      const elapsed = performance.now() - inspStart.current;
      setInspection(elapsed);

      if (elapsed >= INSPECTION_MS + 2000) {
        inspActive.current = false;
        clearHold();
        setInspection(0);
        setP('idle');
        return;
      }
      inspRafRef.current = requestAnimationFrame(tick);
    };
    inspRafRef.current = requestAnimationFrame(tick);
  }, [clearHold, setP, stopInspectionLoop]);

  const beginHold = useCallback(() => {
    setP('holding');
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      if (phaseRef.current !== 'holding') return;
      setP('ready');
      haptic(8);
    }, settingsRef.current.holdMs);
  }, [clearHold, setP]);

  const pressDown = useCallback(() => {
    const current = phaseRef.current;

    if (current === 'running') {
      if (performance.now() - startAt.current < STOP_GUARD_MS) return;
      stop();
      return;
    }
    if (current === 'idle') {
      if (settingsRef.current.inspection) beginInspection();
      else beginHold();
      return;
    }
    if (current === 'inspecting') beginHold();
  }, [beginHold, beginInspection, stop]);

  const releaseHold = useCallback(() => {
    const current = phaseRef.current;

    if (current === 'holding') {
      clearHold();
      setP(inspActive.current ? 'inspecting' : 'idle');
      return;
    }
    if (current === 'ready') start();
  }, [clearHold, setP, start]);

  useEffect(() => {
    if (!enabled) {
      if (phaseRef.current === 'holding' || phaseRef.current === 'ready') {
        clearHold();
        setP(inspActive.current ? 'inspecting' : 'idle');
      }
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      if (event.repeat) return;
      pressDown();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      event.preventDefault();
      releaseHold();
    };

    const onBlur = () => {
      if (phaseRef.current === 'holding' || phaseRef.current === 'ready') {
        clearHold();
        setP(inspActive.current ? 'inspecting' : 'idle');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enabled, clearHold, pressDown, releaseHold, setP]);

  useEffect(
    () => () => {
      clearHold();
      stopRaf();
      stopInspectionLoop();
    },
    [clearHold, stopRaf, stopInspectionLoop],
  );

  // A finger that slides off the timer (or the browser interrupting the gesture)
  // must not leave the timer armed.
  const cancelGesture = useCallback(() => {
    clearHold();
    if (phaseRef.current === 'holding' || phaseRef.current === 'ready') {
      setP(inspActive.current ? 'inspecting' : 'idle');
    }
  }, [clearHold, setP]);

  const inspecting = phase === 'inspecting' || phase === 'holding' || phase === 'ready';
  const remaining = Math.max(0, Math.ceil((INSPECTION_MS - inspection) / 1000));
  const overInspected = inspection >= INSPECTION_MS;
  const warn = inspection >= 12000 && !overInspected;

  let timerText = fmt(display);
  if (inspecting && inspActive.current) timerText = String(remaining);
  else if (phase === 'running' && settings.hideWhileSolving) timerText = '';

  const status =
    phase === 'running'
      ? 'Solving'
      : phase === 'ready'
        ? 'Release to start'
        : phase === 'holding'
          ? 'Hold…'
          : phase === 'inspecting'
            ? 'Inspection'
            : solves.length === 0
              ? 'Hold to start'
              : 'Ready';

  const quick = [5, 12, 50, 100].map((n) => ({ n, value: averageOf(solves, n) }));

  // The scramble preview is dragged inside the stage; the spot is remembered on this device.
  const dockPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const dock = dockRef.current;
    const stage = stageRef.current;
    if (!dock || !stage) return;

    const dockRect = dock.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      dx: event.clientX - dockRect.left,
      dy: event.clientY - dockRect.top,
    };
    // Pin the dock where it sits now, so the first move does not jump under the pointer.
    setDockPos({ x: dockRect.left - stageRect.left, y: dockRect.top - stageRect.top });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // No active pointer to capture (rare); the dock still follows the pointer.
    }
    event.preventDefault();
  };

  const dockPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const dock = dockRef.current;
    const stage = stageRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !dock || !stage) return;

    const rect = stage.getBoundingClientRect();
    setDockPos({
      x: clampWithin(event.clientX - rect.left - drag.dx, rect.width - dock.offsetWidth),
      y: clampWithin(event.clientY - rect.top - drag.dy, rect.height - dock.offsetHeight),
    });
  };

  const dockPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;

    const dock = dockRef.current;
    const stage = stageRef.current;
    if (!dock || !stage) return;

    const dockRect = dock.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    try {
      localStorage.setItem(
        DOCK_POS_KEY,
        JSON.stringify({
          x: Math.round(dockRect.left - stageRect.left),
          y: Math.round(dockRect.top - stageRect.top),
        }),
      );
    } catch {
      // Storage unavailable: the spot still holds until the page is reloaded.
    }
  };

  // A smaller window must not leave the dock hanging outside the stage.
  useEffect(() => {
    if (!dockMoved) return;

    const keepInside = () => {
      const dock = dockRef.current;
      const stage = stageRef.current;
      if (!dock || !stage) return;

      const rect = stage.getBoundingClientRect();
      setDockPos((current) =>
        current
          ? {
              x: clampWithin(current.x, rect.width - dock.offsetWidth),
              y: clampWithin(current.y, rect.height - dock.offsetHeight),
            }
          : current,
      );
    };

    window.addEventListener('resize', keepInside);
    return () => window.removeEventListener('resize', keepInside);
  }, [dockMoved]);

  return (
    <section className="stage" ref={stageRef}>
      <div className="scramble">
        <div className="scramble-top">
          <span className="scramble-meta">{eventLabel(eventId)}</span>
          {scrambleSource === 'random-move' && (
            <span className="scramble-note" title="The random-state generator is unavailable; this scramble was made by random turns">
              random-move fallback
            </span>
          )}
          <button className="icon-btn tiny" onClick={onNewScramble} title="New scramble" aria-label="New scramble">
            <RefreshIcon />
          </button>
        </div>
        <p
          className={`scramble-text${scramble.length > 120 ? ' long' : ''}${scramble ? '' : ' pending'}`}
          data-source={scramble ? (scrambleSource ?? 'unknown') : 'pending'}
        >
          {scramble || (scramblePending ? 'Generating scramble…' : '—')}
        </p>
      </div>

      <div
        className="timer-zone"
        data-phase={phase}
        data-over={overInspected ? 'true' : 'false'}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          // Keeps the release bound to the timer even if the finger drifts off it.
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // No active pointer to capture (rare); the gesture still works.
          }
          pressDown();
        }}
        onPointerUp={(event) => {
          event.preventDefault();
          releaseHold();
        }}
        onPointerCancel={cancelGesture}
        onLostPointerCapture={cancelGesture}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div className={`timer${warn ? ' warn' : ''}${display === 0 && phase === 'idle' ? ' is-empty' : ''}`}>
          {timerText}
        </div>
        <div className="timer-status">{status}</div>
      </div>

      <div className="stage-foot">
        <div className="quick">
          {quick.map(({ n, value }) => (
            <div className="quick-item" key={n}>
              <div className="k">Ao{n}</div>
              <div className={`v${value === 'dnf' ? ' dnf' : value === null ? ' empty' : ''}`}>
                {value === null ? '—' : value === 'dnf' ? 'DNF' : fmt(value)}
              </div>
            </div>
          ))}
        </div>
        <p className="hint">
          Hold <kbd>space</kbd> to arm, release to start, press again to stop
        </p>
        <p className="hint touch-hint">Hold the timer to arm, release to start, tap to stop</p>
      </div>

      {cubeSizeForEvent(eventId) !== null && (
        <div
          ref={dockRef}
          className="preview-dock"
          style={dockPos ? { left: dockPos.x, top: dockPos.y, right: 'auto', bottom: 'auto' } : undefined}
          onPointerDown={dockPointerDown}
          onPointerMove={dockPointerMove}
          onPointerUp={dockPointerUp}
          onPointerCancel={dockPointerUp}
          onLostPointerCapture={dockPointerUp}
          title="Drag to move"
          aria-hidden="true"
        >
          <CubePreview scramble={scramble} eventId={eventId} width={104} />
        </div>
      )}
    </section>
  );
}
