import { useEffect, useMemo, useState } from 'react';
import type { Reconstruction, Solve, Step } from '../lib/types';
import { analyzeReconstruction, buildReconstruction, countMoves, efficiency, templateForEvent } from '../lib/analysis';
import { eventLabel } from '../lib/scramble';
import { recognizeAlg } from '../lib/recognize';
import type { AlgFamily } from '../lib/algs';
import { fmt } from '../lib/stats';
import { CloseIcon, StarIcon } from './Icons';

interface Props {
  solve: Solve;
  onSave: (reconstruction: Reconstruction | undefined) => void;
  onClose: () => void;
}

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function ReconstructionModal({ solve, onSave, onClose }: Props) {
  const [steps, setSteps] = useState<Step[]>(() => {
    if (solve.reconstruction) return solve.reconstruction.steps;
    return templateForEvent(solve.event).map((template) => ({ ...template, moves: '', rating: 0 }));
  });
  const [rotations, setRotations] = useState(() => solve.reconstruction?.rotations ?? '');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const preview = useMemo(
    () => buildReconstruction(steps, solve.event, solve.scramble, rotations),
    [steps, solve, rotations],
  );

  const analysis = useMemo(
    () => analyzeReconstruction(preview, solve.penalty === 'dnf' ? 0 : solve.time + solve.penalty),
    [preview, solve],
  );

  const updateMove = (index: number, moves: string) =>
    setSteps((prev) => prev.map((step, i) => (i === index ? { ...step, moves } : step)));

  const setRating = (index: number, rating: number) =>
    setSteps((prev) => prev.map((step, i) => (i === index ? { ...step, rating } : step)));

  const time = solve.penalty === 'dnf' ? 'DNF' : fmt(solve.time + solve.penalty);

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        className="modal recon-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Solve reconstruction"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2>Reconstruction</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close reconstruction">
            <CloseIcon />
          </button>
        </div>

        <div className="recon-meta">
          <span className="recon-time">{time}</span>
          <span>{eventLabel(solve.event)}</span>
          <span>·</span>
          <span>{formatDate(solve.date)}</span>
        </div>

        <p className="recon-scramble">{solve.scramble}</p>

        <div className="recon-rotations">
          <span className="recon-rot-label">Rotations before the solve</span>
          <input
            className="recon-input recon-rot-input"
            value={rotations}
            onChange={(event) => setRotations(event.target.value)}
            placeholder="z2 y'"
            spellCheck={false}
            autoComplete="off"
            aria-label="Whole-cube rotations made before the first move"
          />
          <span className="recon-rot-hint">not counted as moves</span>
        </div>

        <div className="recon-steps">
          {steps.map((step, index) => {
            const count = countMoves(step.moves);
            const score = efficiency(count, step.reference);
            const family: AlgFamily | null = step.label === 'OLL' ? 'OLL' : step.label === 'PLL' ? 'PLL' : null;
            const match = family && step.moves.trim() ? recognizeAlg(step.moves, family) : null;

            return (
              <div className="recon-step" key={step.label}>
                <div className="recon-step-head">
                  <span className="recon-step-name">{step.label}</span>
                  <span className="recon-step-count">{count > 0 ? `${count} moves` : '—'}</span>
                  <span className={`recon-step-eff${score === null ? ' empty' : ''}`}>
                    {score === null ? '' : `${score}%`}
                  </span>
                  <div className="stars">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={`star${step.rating >= value ? ' on' : ''}`}
                        onClick={() => setRating(index, step.rating === value ? 0 : value)}
                        aria-label={`Rate ${step.label} ${value} out of 5`}
                        aria-pressed={step.rating >= value}
                      >
                        <StarIcon filled={step.rating >= value} />
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  className="recon-input"
                  value={step.moves}
                  onChange={(event) => updateMove(index, event.target.value)}
                  placeholder="R U R' U'"
                  spellCheck={false}
                  autoComplete="off"
                  aria-label={`${step.label} moves`}
                />

                {family && step.moves.trim() && (
                  <div className="alg-hint">
                    <div className="alg-hint-head">
                      {match ? (
                        <>
                          <span className="alg-case">{match.name}</span>
                          <span className="alg-hint-note">
                            {match.alternates.length > 0
                              ? `${match.alternates.length} alternate${match.alternates.length > 1 ? 's' : ''}`
                              : 'no alternate on file'}
                          </span>
                        </>
                      ) : (
                        <span className="alg-miss">No known {family} case matches these moves yet.</span>
                      )}
                    </div>

                    {match && (match.rotations || match.aufBefore || match.aufAfter) && (
                      <div className="alg-setup">
                        {match.rotations && <span className="alg-chip">rotation {match.rotations}</span>}
                        {match.aufBefore && <span className="alg-chip">AUF {match.aufBefore}</span>}
                        {match.aufAfter && <span className="alg-chip">AUF after {match.aufAfter}</span>}
                      </div>
                    )}

                    {match && match.alternates.length > 0 && (
                      <div className="alg-alts">
                        {match.alternates.map((alg) => (
                          <button
                            key={alg}
                            className="alg-alt"
                            title="Use this algorithm"
                            onClick={() => updateMove(index, alg)}
                          >
                            {alg}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {preview.moves > 0 && (
            <div className="recon-insights">
              <div className="recon-insights-head">Areas to improve</div>
              {analysis.improvements.length > 0 ? (
                <ul>
                  {analysis.improvements.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              ) : (
                <p className="recon-empty">No clear weak step — move counts are at or under the benchmarks.</p>
              )}
            </div>
          )}
        </div>

        <div className="recon-foot">
          <div className="recon-summary">
            <span>{preview.moves} moves</span>
            {analysis.tps !== null && <span>{analysis.tps.toFixed(2)} TPS</span>}
            {preview.efficiency !== null && <span>{preview.efficiency}% efficient</span>}
            {preview.moves > 0 && (
              <span className={preview.solved ? 'ok' : 'warn'}>{preview.solved ? 'Solves ✓' : 'Not solved'}</span>
            )}
          </div>

          <div className="recon-actions">
            {solve.reconstruction && (
              <button
                className="link-btn danger"
                onClick={() => {
                  onSave(undefined);
                  onClose();
                }}
              >
                Remove
              </button>
            )}
            <button className="ghost-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              className="primary-btn"
              disabled={preview.moves === 0}
              onClick={() => {
                onSave(preview);
                onClose();
              }}
            >
              Save
            </button>
          </div>
        </div>

        <p className="modal-note">
          Efficiency compares each step's move count with a benchmark (cross 8, F2L 8, OLL 9, PLL 12), so fewer moves
          scores higher. Rotations such as z2 or y' are recorded with the reconstruction but are not counted. Stars are
          your own rating of the step.
        </p>
      </div>
    </div>
  );
}
