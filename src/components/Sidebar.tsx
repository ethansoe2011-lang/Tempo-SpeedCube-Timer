import { Fragment, useEffect, useState } from 'react';
import type { Session, Solve } from '../lib/types';
import { eventLabel } from '../lib/scramble';
import { averageOf, fmt } from '../lib/stats';
import { analyzeReconstruction, countMoves, efficiency } from '../lib/analysis';
import { CloseIcon, PlusIcon } from './Icons';
import CubePreview from './CubePreview';

interface Props {
  sessions: Session[];
  active: Session;
  open: boolean;
  onClose: () => void;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onRenameSession: (id: string, name: string) => void;
  onDeleteSession: (id: string) => void;
  onPenalty: (id: string, penalty: Solve['penalty']) => void;
  onDeleteSolve: (id: string) => void;
  onClear: () => void;
  onReconstruct: (solve: Solve) => void;
}

function ReconstructionSummary({ solve }: { solve: Solve }) {
  const reconstruction = solve.reconstruction;
  if (!reconstruction) return null;

  const analysis = analyzeReconstruction(
    reconstruction,
    solve.penalty === 'dnf' ? 0 : solve.time + solve.penalty,
  );

  return (
    <>
      <ul className="recon-list">
        {reconstruction.steps
          .filter((step) => step.moves.trim())
          .map((step) => {
            const moves = countMoves(step.moves);
            const score = efficiency(moves, step.reference);
            return (
              <li key={step.label}>
                <span className="recon-list-name">{step.label}</span>
                <span>{moves} mv</span>
                <span>{score === null ? '—' : `${score}%`}</span>
              </li>
            );
          })}
      </ul>

      <div className="recon-total">
        {reconstruction.rotations && <span className="recon-rot">{reconstruction.rotations}</span>}
        <span>{reconstruction.moves} moves</span>
        {analysis.tps !== null && <span>{analysis.tps.toFixed(2)} TPS</span>}
        {reconstruction.efficiency !== null && <span>{reconstruction.efficiency}% overall</span>}
        <span className={reconstruction.solved ? 'ok' : 'warn'}>
          {reconstruction.solved ? 'Solved' : 'Unverified'}
        </span>
      </div>

      {analysis.improvements.length > 0 && (
        <ul className="recon-insights">
          {analysis.improvements.slice(0, 3).map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </>
  );
}

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

export default function Sidebar({
  sessions,
  active,
  open,
  onClose,
  onSelectSession,
  onNewSession,
  onRenameSession,
  onDeleteSession,
  onPenalty,
  onDeleteSolve,
  onClear,
  onReconstruct,
}: Props) {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(active.name);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(null);
  }, [active.id]);

  const rows = active.solves
    .map((solve, index) => ({ solve, index: index + 1, ao5: averageOf(active.solves.slice(0, index + 1), 5) }))
    .reverse();

  const commitRename = () => {
    const name = draft.trim();
    if (name && name !== active.name) onRenameSession(active.id, name);
    setRenaming(false);
  };

  return (
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <div className="sidebar-head">
        {renaming ? (
          <form
            className="session-row"
            onSubmit={(event) => {
              event.preventDefault();
              commitRename();
            }}
          >
            <input
              className="rename-input"
              value={draft}
              autoFocus
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitRename}
              aria-label="Session name"
            />
          </form>
        ) : (
          <div className="session-row">
            <select
              value={active.id}
              onChange={(event) => onSelectSession(event.target.value)}
              aria-label="Session"
            >
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.name}
                </option>
              ))}
            </select>
            <button className="icon-btn" title="New session" aria-label="New session" onClick={onNewSession}>
              <PlusIcon />
            </button>
            <button className="icon-btn mobile-only" title="Close" aria-label="Close sessions" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
        )}

        <div className="session-tools">
          <button
            className="link-btn"
            onClick={() => {
              setDraft(active.name);
              setRenaming(true);
            }}
          >
            Rename
          </button>
          <button
            className="link-btn danger"
            disabled={sessions.length < 2}
            onClick={() => onDeleteSession(active.id)}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="solves-head">
        <span>#</span>
        <span>Time</span>
        <span className="right">Ao5</span>
      </div>

      <ol className="solves">
        {rows.map(({ solve, index, ao5 }) => (
          <Fragment key={solve.id}>
            <li
              className="solve"
              data-pen={solve.penalty === 'dnf' ? 'dnf' : solve.penalty === 2 ? 'plus2' : 'none'}
              data-selected={selectedId === solve.id ? 'true' : 'false'}
              onClick={() => setSelectedId(selectedId === solve.id ? null : solve.id)}
            >
              <span className="idx">
                {index}
                {solve.reconstruction && <span className="dot" />}
              </span>
              <span className="t">{solve.penalty === 'dnf' ? 'DNF' : fmt(solve.time + solve.penalty)}</span>
              <span className="a">{ao5 === null ? '' : ao5 === 'dnf' ? 'DNF' : fmt(ao5)}</span>
              <div className="solve-actions">
                <button
                  className="chip-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onPenalty(solve.id, solve.penalty === 2 ? 0 : 2);
                  }}
                  title="Toggle +2"
                >
                  +2
                </button>
                <button
                  className="chip-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onPenalty(solve.id, solve.penalty === 'dnf' ? 0 : 'dnf');
                  }}
                  title="Toggle DNF"
                >
                  DNF
                </button>
                <button
                  className="chip-btn danger"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDeleteSolve(solve.id);
                  }}
                  title="Delete solve"
                  aria-label="Delete solve"
                >
                  ×
                </button>
              </div>
            </li>

            {selectedId === solve.id && (
              <li className="solve-detail">
                <div className="solve-detail-head">
                  <span className="solve-detail-date">{formatDate(solve.date)}</span>
                  {solve.penalty !== 0 && (
                    <span className={`tag${solve.penalty === 'dnf' ? ' dnf' : ''}`}>
                      {solve.penalty === 'dnf' ? 'DNF' : '+2'}
                    </span>
                  )}
                </div>
                <p className="solve-detail-scramble">{solve.scramble}</p>
                <CubePreview
                  scramble={solve.scramble}
                  eventId={solve.event}
                  width={126}
                  className="solve-detail-cube"
                />

                <ReconstructionSummary solve={solve} />

                <div className="solve-detail-actions">
                  <button className="mini-btn" onClick={() => onReconstruct(solve)}>
                    {solve.reconstruction ? 'Edit reconstruction' : 'Reconstruct solve'}
                  </button>
                </div>
              </li>
            )}
          </Fragment>
        ))}
      </ol>

      {rows.length === 0 && (
        <div className="solves-empty">
          <p>No solves in this session yet.</p>
          <p className="muted">Hold the space bar to arm the timer, then release.</p>
        </div>
      )}

      <div className="sidebar-foot">
        <span>
          {active.solves.length} solves · {eventLabel(active.event)}
        </span>
        <button className="link-btn danger" onClick={onClear} disabled={active.solves.length === 0}>
          Clear
        </button>
      </div>
    </aside>
  );
}
