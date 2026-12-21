import React, { useMemo, useState } from 'react';
import { Radio, Sparkles } from 'lucide-react';
import type { BallEvent } from '../types';
import { formatBallOver, formatTime, getBallChipLabel } from '../utils/format';
import { BallBadge } from './BallBadge';
import { ListSkeleton } from './Skeletons';

interface BallFeedProps {
  balls: BallEvent[];
  isLoading: boolean;
  limit?: number;
  showFilters?: boolean;
}

type FilterKey = 'all' | 'boundaries' | 'wickets' | 'extras' | 'inn1' | 'inn2';

export const BallFeed: React.FC<BallFeedProps> = ({
  balls,
  isLoading,
  limit = 40,
  showFilters = false,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');

  const filteredBalls = useMemo(() => {
    let list = balls;
    if (filter === 'boundaries') list = list.filter((b) => b.runs >= 4 && !b.wicket);
    else if (filter === 'wickets') list = list.filter((b) => b.wicket);
    else if (filter === 'extras') list = list.filter((b) => b.extras > 0);
    else if (filter === 'inn1') list = list.filter((b) => b.innings === 1);
    else if (filter === 'inn2') list = list.filter((b) => b.innings === 2);
    return list.slice(0, limit);
  }, [balls, filter, limit]);

  const filters: Array<{ key: FilterKey; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'boundaries', label: '4s & 6s' },
    { key: 'wickets', label: 'Wickets' },
    { key: 'extras', label: 'Extras' },
    { key: 'inn1', label: 'Inn 1' },
    { key: 'inn2', label: 'Inn 2' },
  ];

  return (
    <div className="glass-panel flex flex-col rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Ball-by-Ball Commentary</h2>
        </div>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {balls.length} deliveries
        </span>
      </div>

      {showFilters && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar border-b border-slate-800/60 px-4 py-2.5">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                filter === f.key
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800/60 text-slate-400 border border-transparent hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      <div className="max-h-[540px] divide-y divide-slate-800/60 overflow-y-auto px-4 py-2">
        {isLoading && balls.length === 0 ? (
          <div className="py-3">
            <ListSkeleton rows={6} />
          </div>
        ) : filteredBalls.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No deliveries match this view yet. Live balls will appear automatically.
          </div>
        ) : (
          filteredBalls.map((b) => (
            <article
              key={`${b.matchId}-${b.seq}`}
              className="flex gap-3 py-3 animate-ball-in"
            >
              <div className="flex w-12 shrink-0 flex-col items-center gap-1 pt-0.5">
                <span className="font-mono text-xs font-bold text-slate-300 tabular-nums">
                  {formatBallOver(b)}
                </span>
                <BallBadge
                  label={getBallChipLabel(b)}
                  runs={b.runs}
                  wicket={b.wicket}
                  extraType={b.extraType}
                  size="sm"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">
                    {b.bowler} to {b.batsman}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Inn {b.innings} • #{b.seq}
                  </span>
                  {b.aiGenerated && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                      <Sparkles className="h-2.5 w-2.5" />
                      AI
                    </span>
                  )}
                  <span className="ml-auto font-mono text-[10px] text-slate-500">
                    {formatTime(b.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-200">{b.commentary}</p>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
};

