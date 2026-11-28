import { useState } from 'react';
import { FOUR_LOOK_NAMES, OLL_CASES, PLL_CASES, type AlgCase, type AlgFamily } from '../lib/algs';
import { inverseAlg } from '../lib/cube';
import AlgDrillModal from './AlgDrillModal';
import LastLayerPreview from './LastLayerPreview';

const AUFS = ['', 'U', 'U2', "U'"];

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

interface Props {
  /** Learned case names, kept in the account database so they follow the solver. */
  learned: string[];
  onLearnedChange: (names: string[]) => void;
}

export default function AlgsPage({ learned, onLearnedChange }: Props) {
  const [family, setFamily] = useState<AlgFamily>('OLL');
  const [drill, setDrill] = useState<Drill | null>(null);
  const [fourLook, setFourLook] = useState(false);
  const [unlearnedOnly, setUnlearnedOnly] = useState(false);
  const setCases = family === 'OLL' ? OLL_CASES : PLL_CASES;
  const cases = fourLook ? setCases.filter((item) => FOUR_LOOK_NAMES.has(item.name)) : setCases;
  const remaining = cases.filter((item) => !learned.includes(item.name)).length;
  const shown = unlearnedOnly ? cases.filter((item) => !learned.includes(item.name)) : cases;

  const startDrill = (item: AlgCase) =>
    setDrill({
      name: item.name,
      family: item.family,
      alg: item.algs[0],
      scramble: scrambleFor(item.algs[0]),
    });

  /** Undoes a mistaken tap, and the removal travels in the same synced list. */
  const unmark = (name: string) => onLearnedChange(learned.filter((entry) => entry !== name));

  const finishDrill = () => {
    const name = drill?.name;
    setDrill(null);
    if (!name || learned.includes(name)) return;
    onLearnedChange([...learned, name]);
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

        <div className="alg-controls">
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
          <button
            type="button"
            className="alg-filter"
            aria-pressed={fourLook}
            onClick={() => setFourLook((current) => !current)}
            title="Four look last layer: 2-look OLL and 2-look PLL"
            aria-label="Only show four look last layer cases"
          >
            4LLL
          </button>
        </div>
      </div>

      <div className="alg-meta">
        <span>
          {shown.length === cases.length ? `${cases.length} ${family} cases` : `${shown.length} of ${cases.length} ${family} cases`}
        </span>
        <button
          type="button"
          className="alg-filter alg-filter--count"
          aria-pressed={unlearnedOnly}
          onClick={() => setUnlearnedOnly((current) => !current)}
          title={unlearnedOnly ? 'Show every case again' : 'Hide the cases you have already learned'}
        >
          Unlearned only
          <span className="alg-filter-count">{remaining} left</span>
        </button>
        <span className="alg-meta-note">
          {family === 'OLL' ? 'Orientation: the whole top face, F2L done' : 'Permutation: top face solved, last layer permuted'}
        </span>
      </div>

      {shown.length === 0 && (
        <p className="alg-empty">
          {unlearnedOnly
            ? 'Every case in this set is marked learned. Turn the filter off to see them again.'
            : 'No cases to show.'}
        </p>
      )}

      <div className="alg-grid">
        {shown.map((item) => {
          const isLearned = learned.includes(item.name);

          return (
            <section className={isLearned ? 'alg-card alg-card--learned' : 'alg-card'} key={item.name}>
              <div className="alg-card-head">
                <h2>
                  {item.name}
                  {isLearned && <span className="alg-learned-tag">learned</span>}
                </h2>
                <div className="alg-card-actions">
                  {isLearned && (
                    <button
                      type="button"
                      className="alg-unlearn"
                      onClick={() => unmark(item.name)}
                      aria-label={`Unmark ${item.name} as learned`}
                      title="Mark this case as not learned again"
                    >
                      Unlearn
                    </button>
                  )}
                  <button
                    type="button"
                    className="alg-learn"
                    onClick={() => startDrill(item)}
                    aria-label={isLearned ? `Learn ${item.name} again` : `Learn ${item.name}`}
                  >
                    Learn
                  </button>
                </div>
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
