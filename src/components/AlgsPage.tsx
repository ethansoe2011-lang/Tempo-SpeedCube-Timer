import { useState } from 'react';
import { OLL_CASES, PLL_CASES, type AlgFamily } from '../lib/algs';
import { inverseAlg } from '../lib/cube';
import LastLayerPreview from './LastLayerPreview';

export default function AlgsPage() {
  const [family, setFamily] = useState<AlgFamily>('OLL');
  const cases = family === 'OLL' ? OLL_CASES : PLL_CASES;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Algorithms</h1>
          <p className="page-sub">
            {family === 'OLL'
              ? 'Each diagram is the top of the cube for the exact case the algorithm beside it solves. Yellow is a sticker showing the top colour, grey is one that is not.'
              : 'Each diagram is the top of the cube for the exact case the algorithm beside it solves. The top face is yellow; the sides keep their colours, since which side a sticker belongs to is what separates one permutation from another.'}
          </p>
        </div>

        <div className="segmented" role="tablist" aria-label="Algorithm set">
          {(['OLL', 'PLL'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={family === name}
              aria-pressed={family === name}
              onClick={() => setFamily(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="alg-meta">
        <span>
          {cases.length} {family} cases
        </span>
        <span className="alg-meta-note">
          {family === 'OLL' ? 'Orientation: the whole top face, F2L done' : 'Permutation: top face solved, last layer permuted'}
        </span>
      </div>

      <div className="alg-grid">
        {cases.map((item) => (
          <section className="alg-card" key={item.name}>
            <h2>{item.name}</h2>
            <div className="alg-rows">
              {item.algs.map((alg, index) => (
                <div className="alg-row" key={alg}>
                  <LastLayerPreview
                    scramble={inverseAlg(alg)}
                    width={100}
                    className="alg-cube"
                    scheme={family === 'OLL' ? 'orientation' : 'permutation'}
                    label={`${item.name} case${index > 0 ? ' for the alternate algorithm' : ''}, seen from above: the last layer this algorithm solves`}
                  />
                  <div className="alg-body">
                    <code>{alg}</code>
                    {index > 0 && <span className="alg-tag">alt</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
