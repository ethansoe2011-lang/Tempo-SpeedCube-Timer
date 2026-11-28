import { useEffect, useState } from 'react';
import { OLL_CASES, PLL_CASES, type AlgCase, type AlgFamily } from '../lib/algs';
import { inverseAlg } from '../lib/cube';
import AlgDrillModal from './AlgDrillModal';
import LastLayerPreview from './LastLayerPreview';

const LEARNED_KEY = 'tempo.algs.learned.v1';
const AUFS = ['', 'U', 'U2', "U'"];

function loadLearned(): string[] {
  try {
    const raw = localStorage.getItem(LEARNED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

function saveLearned(names: string[]): void {
  try {
    localStorage.setItem(LEARNED_KEY, JSON.stringify(names));
  } catch {
    // Storage unavailable: the case still keeps its highlight for this visit.
  }
}

/**
 * A scramble that lands on this exact case: the algorithm written backwards, then an AUF.
 * With F2L solved and this case on the last layer, the AUF is the only freedom left, so a
 * repeat shows the same case from a different angle.
 */
function scrambleFor(alg: string): string {
  const auf = AUFS[Math.floor(Math.random() * AUFS.length)];
  return [inverseAlg(alg), auf].filter(Boolean).join(' ');
}

interface Drill {
  name: string;
  family: AlgFamily;
  alg: string;
  scramble: string;
}

export default function AlgsPage() {
  const [family, setFamily] = useState<AlgFamily>('OLL');
  const [learned, setLearned] = useState<string[]>(loadLearned);
  const [drill, setDrill] = useState<Drill | null>(null);
  const cases = family === 'OLL' ? OLL_CASES : PLL_CASES;

  useEffect(() => saveLearned(learned), [learned]);

  const startDrill = (item: AlgCase) =>
    setDrill({
      name: item.name,
      family: item.family,
      alg: item.algs[0],
      scramble: scrambleFor(item.algs[0]),
    });

  const finishDrill = () => {
    const name = drill?.name;
    setDrill(null);
    if (!name) return;
    setLearned((prev) => (prev.includes(name) ? prev : [...prev, name]));
  };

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
        {cases.map((item) => {
          const isLearned = learned.includes(item.name);

          return (
            <section className={isLearned ? 'alg-card alg-card--learned' : 'alg-card'} key={item.name}>
              <div className="alg-card-head">
                <h2>
                  {item.name}
                  {isLearned && <span className="alg-learned-tag">learned</span>}
                </h2>
                <button
                  type="button"
                  className="alg-learn"
                  onClick={() => startDrill(item)}
                  aria-label={isLearned ? `Learn ${item.name} again` : `Learn ${item.name}`}
                >
                  Learn
                </button>
              </div>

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
          );
        })}
      </div>

      {drill && (
        <AlgDrillModal
          name={drill.name}
          family={drill.family}
          alg={drill.alg}
          scramble={drill.scramble}
          onNext={() => setDrill((current) => (current ? { ...current, scramble: scrambleFor(current.alg) } : current))}
          onFinish={finishDrill}
          onClose={() => setDrill(null)}
        />
      )}
    </main>
  );
}
