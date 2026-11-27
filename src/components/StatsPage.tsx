import type { Session, Solve } from '../lib/types';
import {
  bestAverageWindow,
  effective,
  fmt,
  histogram,
  improvement,
  median,
  sessionStats,
} from '../lib/stats';
import { eventLabel } from '../lib/scramble';

const CHART_W = 640;
const CHART_H = 190;
const PAD = 16;

interface Props {
  session: Session;
}

export default function StatsPage({ session }: Props) {
  const solves = session.solves;
  const stats = sessionStats(solves);
  const med = median(solves);
  const hist = histogram(solves, 12);
  const prog = improvement(solves);
  const bests = [5, 12, 50, 100].map((n) => ({ n, window: bestAverageWindow(solves, n) }));

  const timed = solves
    .map((solve, index) => ({ solve, index: index + 1, time: effective(solve) }))
    .filter((point): point is { solve: Solve; index: number; time: number } => point.time !== null);

  const times = timed.map((point) => point.time);
  const min = times.length ? Math.min(...times) : 0;
  const max = times.length ? Math.max(...times) : 0;
  const span = max - min || 1;
  const x = (index: number) =>
    PAD + (timed.length <= 1 ? 0 : (index / (timed.length - 1)) * (CHART_W - PAD * 2));
  const y = (time: number) => CHART_H - PAD - ((time - min) / span) * (CHART_H - PAD * 2);
  const line = timed.map((point, index) => `${x(index).toFixed(1)},${y(point.time).toFixed(1)}`).join(' ');
  const tallestBucket = Math.max(1, ...hist.buckets.map((bucket) => bucket.count));

  const plus2 = solves.filter((solve) => solve.penalty === 2).length;
  const dnf = solves.filter((solve) => solve.penalty === 'dnf').length;

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>{session.name}</h1>
          <p className="page-sub">
            {eventLabel(session.event)} · {solves.length} {solves.length === 1 ? 'solve' : 'solves'}
          </p>
        </div>
      </div>

      <div className="tiles">
        <div className="tile">
          <span className="k">Best</span>
          <span className="v accent">{stats.best === null ? '—' : fmt(stats.best)}</span>
        </div>
        <div className="tile">
          <span className="k">Mean</span>
          <span className="v">{stats.mean === null ? '—' : fmt(stats.mean)}</span>
        </div>
        <div className="tile">
          <span className="k">Median</span>
          <span className="v">{med === null ? '—' : fmt(med)}</span>
        </div>
        <div className="tile">
          <span className="k">Worst</span>
          <span className="v">{stats.worst === null ? '—' : fmt(stats.worst)}</span>
        </div>
        <div className="tile">
          <span className="k">Std dev</span>
          <span className="v">{stats.deviation === null ? '—' : `${(stats.deviation / 1000).toFixed(2)}s`}</span>
        </div>
        <div className="tile">
          <span className="k">DNF / +2</span>
          <span className="v">
            {dnf} / {plus2}
          </span>
        </div>
      </div>

      <section className="panel">
        <h2>Time distribution</h2>
        {hist.buckets.length === 0 ? (
          <p className="panel-note">No timed solves in this session yet.</p>
        ) : (
          <>
            <div className="hist">
              {hist.buckets.map((bucket) => (
                <div
                  className="hist-col"
                  key={bucket.from}
                  title={`${fmt(bucket.from)}–${fmt(bucket.to)}: ${bucket.count}`}
                >
                  <span className="hist-count">{bucket.count || ''}</span>
                  <div className="hist-bar" style={{ height: `${(bucket.count / tallestBucket) * 100}%` }} />
                </div>
              ))}
            </div>
            <div className="hist-axis">
              <span>{fmt(hist.min)}</span>
              <span>{fmt(hist.max)}</span>
            </div>
          </>
        )}
      </section>

      <section className="panel">
        <h2>
          Times over the session
          {prog && (
            <span className={`card-note ${prog.percent >= 0 ? 'up' : 'down'}`}>
              {prog.percent >= 0 ? '−' : '+'}
              {Math.abs(prog.percent).toFixed(1)}% in the second half
            </span>
          )}
        </h2>
        {timed.length < 2 ? (
          <p className="panel-note">Two timed solves are needed to draw a trend.</p>
        ) : (
          <svg
            className="chart"
            viewBox={`0 0 ${CHART_W} ${CHART_H}`}
            role="img"
            aria-label="Solve times in order, with the session mean"
          >
            {stats.mean !== null && (
              <line
                className="chart-mean"
                x1={PAD}
                x2={CHART_W - PAD}
                y1={y(stats.mean)}
                y2={y(stats.mean)}
              />
            )}
            <polyline className="chart-line" points={line} />
            {timed.length <= 80 &&
              timed.map((point, index) => (
                <circle
                  key={point.solve.id}
                  className={`chart-dot${point.time === min ? ' best' : ''}`}
                  cx={x(index)}
                  cy={y(point.time)}
                  r={2.6}
                >
                  <title>{`#${point.index} · ${fmt(point.time)}`}</title>
                </circle>
              ))}
          </svg>
        )}
      </section>

      <section className="panel">
        <h2>Best averages</h2>
        <div className="facts">
          {bests.map(({ n, window }) => (
            <div key={n}>
              <span className="k">Ao{n}</span>
              <span className="v">
                {window ? `${fmt(window.average)} · #${window.entries[0].position}–${window.entries[window.entries.length - 1].position}` : '—'}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Consistency</h2>
        <div className="facts">
          <div>
            <span className="k">Spread</span>
            <span className="v">
              {stats.best !== null && stats.worst !== null
                ? `${((stats.worst - stats.best) / 1000).toFixed(2)}s`
                : '—'}
            </span>
          </div>
          <div>
            <span className="k">First half mean</span>
            <span className="v">{prog ? fmt(prog.first) : '—'}</span>
          </div>
          <div>
            <span className="k">Second half mean</span>
            <span className="v">{prog ? fmt(prog.second) : '—'}</span>
          </div>
          <div>
            <span className="k">Consistency</span>
            <span className="v">
              {stats.mean && stats.deviation !== null
                ? `${((stats.deviation / stats.mean) * 100).toFixed(1)}%`
                : '—'}
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
