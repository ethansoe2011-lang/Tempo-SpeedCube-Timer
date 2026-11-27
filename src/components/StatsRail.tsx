import { Fragment, useState } from 'react';
import type { EventId, Solve } from '../lib/types';
import { bestAverageWindow, bestSolve, effective, fmt, sessionStats } from '../lib/stats';
import { eventLabel } from '../lib/scramble';
import CubePreview from './CubePreview';

interface Props {
  solves: Solve[];
  eventId: EventId;
}

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

export default function StatsRail({ solves, eventId }: Props) {
  const [openAverage, setOpenAverage] = useState<number | null>(null);
  const [openSolve, setOpenSolve] = useState<string | null>(null);
  const [bestOpen, setBestOpen] = useState(false);

  const stats = sessionStats(solves);
  const bestEntry = bestSolve(solves);
  const bests = [5, 12, 50, 100].map((n) => ({ n, window: bestAverageWindow(solves, n) }));

  const recent = solves.slice(-40);
  const times = recent.map((s) => effective(s)).filter((t): t is number => t !== null);
  const fastest = times.length ? Math.min(...times) : 0;
  const slowest = times.length ? Math.max(...times) : 0;
  const spread = slowest - fastest || 1;

  return (
    <aside className="rail">
      <div className="rail-head">
        <span className="rail-label">Session stats</span>
        <span className="rail-event">{eventLabel(eventId)}</span>
      </div>

      <section className="card">
        <div className="stat-grid">
          <div className="stat">
            <div className="k">Solves</div>
            <div className="v">{stats.count}</div>
          </div>
          <button
            type="button"
            className={`stat hi${bestEntry ? ' clickable' : ''}${bestOpen ? ' open' : ''}`}
            disabled={!bestEntry}
            aria-expanded={bestEntry ? bestOpen : undefined}
            title={bestEntry ? 'Show the scramble of this solve' : undefined}
            onClick={() => setBestOpen((open) => !open)}
          >
            <div className="k">Best</div>
            <div className="v">{stats.best === null ? '—' : fmt(stats.best)}</div>
          </button>
          <div className="stat">
            <div className="k">Mean</div>
            <div className="v">{stats.mean === null ? '—' : fmt(stats.mean)}</div>
          </div>
          <div className="stat">
            <div className="k">σ</div>
            <div className="v">{stats.deviation === null ? '—' : (stats.deviation / 1000).toFixed(2)}</div>
          </div>
        </div>
        {bestOpen && bestEntry && (
          <div className="avg-detail stat-detail">
            <p className="solve-detail-scramble">{bestEntry.solve.scramble}</p>
            <CubePreview
              scramble={bestEntry.solve.scramble}
              eventId={bestEntry.solve.event}
              width={112}
              className="solve-detail-cube"
            />
            <span className="avg-detail-date">
              #{bestEntry.position} · {formatDate(bestEntry.solve.date)}
            </span>
          </div>
        )}

        <div className="stat-foot">
          <span>Worst {stats.worst === null ? '—' : fmt(stats.worst)}</span>
          <span>{stats.dnf > 0 ? `${stats.dnf} DNF` : 'No DNFs'}</span>
        </div>
      </section>

      <section className="card">
        <h3>Best averages</h3>
        <div className="avg-list">
          {bests.map(({ n, window }) => {
            const open = openAverage === n;
            return (
              <Fragment key={n}>
                <button
                  type="button"
                  className={`avg-row${window ? ' clickable' : ''}${open ? ' open' : ''}`}
                  disabled={!window}
                  aria-expanded={window ? open : undefined}
                  title={window ? `Show the ${n} solves behind this average` : undefined}
                  onClick={() => {
                    if (!window) return;
                    setOpenAverage(open ? null : n);
                    setOpenSolve(null);
                  }}
                >
                  <span className="k">
                    Ao{n}
                    {window && <span className="caret">{open ? '\u25BE' : '\u25B8'}</span>}
                  </span>
                  <span className={`v${window ? '' : ' empty'}`}>{window ? fmt(window.average) : '—'}</span>
                </button>

                {open && window && (
                  <div className="avg-times">
                    {window.entries.map((entry) => {
                      const detail = openSolve === entry.solve.id;
                      return (
                        <Fragment key={entry.solve.id}>
                          <button
                            type="button"
                            className={`avg-time${entry.counted ? '' : ' dropped'}${detail ? ' open' : ''}`}
                            onClick={() => setOpenSolve(detail ? null : entry.solve.id)}
                            title={entry.counted ? 'Counted in the average' : 'Dropped as fastest/slowest'}
                          >
                            <span className="k">{entry.position}</span>
                            <span className={`v${entry.time === null ? ' dnf' : ''}`}>
                              {entry.time === null ? 'DNF' : fmt(entry.time)}
                            </span>
                          </button>

                          {detail && (
                            <div className="avg-detail">
                              <p className="solve-detail-scramble">{entry.solve.scramble}</p>
                              <CubePreview
                                scramble={entry.solve.scramble}
                                eventId={entry.solve.event}
                                width={112}
                                className="solve-detail-cube"
                              />
                              <span className="avg-detail-date">{formatDate(entry.solve.date)}</span>
                            </div>
                          )}
                        </Fragment>
                      );
                    })}
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h3>
          Last {recent.length}
          {recent.length > 0 && <span className="card-note">{fmt(fastest)} best</span>}
        </h3>
        <div className="spark">
          {recent.map((solve) => {
            const time = effective(solve);
            if (time === null) return <span key={solve.id} className="bar dnf" style={{ height: '100%' }} />;
            const height = 16 + (84 * (slowest - time)) / spread;
            return (
              <span
                key={solve.id}
                className={`bar${time === fastest ? ' best' : ''}`}
                style={{ height: `${height}%` }}
                title={`${fmt(time)}`}
              />
            );
          })}
        </div>
        <div className="spark-foot">
          <span>{recent.length ? `range ${fmt(fastest)} – ${fmt(slowest)}` : 'No solves yet'}</span>
        </div>
      </section>
    </aside>
  );
}
