import React from 'react';
import { Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../types';
import { ListSkeleton } from './Skeletons';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  isLoading: boolean;
  limit?: number;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  entries,
  isLoading,
  limit = 10,
}) => {
  const shown = entries.slice(0, limit);

  return (
    <div className="glass-panel rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-white">Leaderboard</h2>
        </div>
        <span className="text-[11px] text-slate-400">{entries.length} fans</span>
      </div>

      <div className="p-3">
        {isLoading && entries.length === 0 ? (
          <ListSkeleton rows={4} />
        ) : shown.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            No predictions yet. Be the first to top the leaderboard!
          </div>
        ) : (
          <div className="space-y-1.5">
            {shown.map((entry) => {
              const rankBadge =
                entry.rank === 1
                  ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                  : entry.rank === 2
                    ? 'bg-slate-300/15 text-slate-200 border-slate-300/30'
                    : entry.rank === 3
                      ? 'bg-orange-500/15 text-orange-300 border-orange-400/30'
                      : 'bg-slate-800/70 text-slate-400 border-slate-700/60';

              return (
                <div
                  key={entry.userId}
                  className="flex items-center gap-3 rounded-xl border border-slate-800/70 bg-slate-900/45 px-3 py-2 transition hover:border-slate-700"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] font-bold ${rankBadge}`}
                  >
                    {entry.rank}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-white">{entry.name}</div>
                    <div className="text-[10px] text-slate-400">
                      {entry.correctPredictions} exact / {entry.totalPredictions} picks
                    </div>
                  </div>
                  <div className="text-right font-mono text-sm font-bold text-emerald-400 tabular-nums">
                    {entry.totalPoints}
                    <span className="ml-0.5 text-[10px] font-normal text-slate-500">pts</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

