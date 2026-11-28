import { useEffect, useState } from 'react';
import type { AlgFamily } from '../lib/algs';
import { inverseAlg } from '../lib/cube';
import LastLayerPreview from './LastLayerPreview';
import { CloseIcon } from './Icons';

interface Props {
  name: string;
  family: AlgFamily;
  alg: string;
  scramble: string;
  onNext: () => void;
  onFinish: () => void;
  onClose: () => void;
}

export default function AlgDrillModal({ name, family, alg, scramble, onNext, onFinish, onClose }: Props) {
  const [revealed, setRevealed] = useState(false);

  // Every new scramble starts hidden again, so each repeat is a real recall check.
  useEffect(() => setRevealed(false), [scramble]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        className="modal drill-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Learning ${name}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{name}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close without marking this case learned">
            <CloseIcon />
          </button>
        </div>

        <div className="drill-top">
          <LastLayerPreview
            scramble={inverseAlg(alg)}
            width={82}
            className="alg-cube"
            scheme={family === 'OLL' ? 'orientation' : 'permutation'}
            label={`${name} case, seen from above`}
          />
          <div className="drill-ref">
            <span className="drill-ref-label">Your algorithm</span>
            {revealed ? (
              <code>{alg}</code>
            ) : (
              <button
                type="button"
                className="drill-reveal"
                onClick={() => setRevealed(true)}
                aria-label={`Reveal the algorithm for ${name}`}
              >
                Tap to reveal
              </button>
            )}
          </div>
        </div>

        <p className="drill-scramble">{scramble}</p>

        <p className="drill-note">
          Scrambling a solved cube lands on exactly this case. Solve it from memory, reveal the algorithm only when you
          are stuck, and press finish when you are done.
        </p>

        <div className="drill-actions">
          <button type="button" className="ghost-btn" onClick={onNext}>
            Next scramble
          </button>
          <button type="button" className="primary-btn" onClick={onFinish}>
            Finish
          </button>
        </div>
      </div>
    </div>
  );
}
