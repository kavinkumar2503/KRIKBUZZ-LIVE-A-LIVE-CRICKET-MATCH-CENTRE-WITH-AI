import React from 'react';
import { Award, Trophy } from 'lucide-react';
import { useMatchContext } from '../context/MatchContext';
import { ListSkeleton } from '../components/Skeletons';

export const LeaderboardPage: React.FC = () => {
  const { leaderboard, isLoading } = useMatchContext();
  const topThree = leaderboard.slice(0, 3);

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-6 w-6 text-amber-400" />
          <div>
            <h1 className="text-xl font-extrabold text-white">Fan Prediction Leaderboard</h1>
            <p className="text-xs text-slate-400">
              Live rankings updated automatically after every completed over.
            </p>
          </div>
        </div>

        {topThree.length > 0 && (
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {topThree.map((entry) => {
              const accent =
                entry.rank === 1
                  ? 'border-amber-400/40 bg-amber-500/10'
                  : entry.rank === 2
                    ? 'border-slate-300/30 bg-slate-500/10'
                    : 'border-orange-400/30 bg-orange-500/10';
              return (
                <div key={entry.userId} className={`rounded-2xl border p-4 ${accent}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold uppercase text-slate-300">
                      #{entry.rank}
                    </span>
                    <Award className="h-4 w-4 text-amber-300" />
                  </div>
                  <div className="mt-2 truncate text-base font-bold text-white">{entry.name}</div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                    {entry.totalPoints} <span className="text-xs font-normal text-slate-400">pts</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {entry.correctPredictions} exact • {entry.totalPredictions} predictions
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          {isLoading && leaderboard.length === 0 ? (
            <div className="p-5">
              <ListSkeleton rows={6} />
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No leaderboard entries yet. Submit an over prediction to appear here!
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">Rank</th>
                  <th className="px-5 py-3">Fan</th>
                  <th className="px-4 py-3 text-right">Predictions</th>
                  <th className="px-4 py-3 text-right">Exact Hits</th>
                  <th className="px-5 py-3 text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {leaderboard.map((row) => (
                  <tr key={row.userId} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-mono font-bold text-slate-300">#{row.rank}</td>
                    <td className="px-5 py-3 font-semibold text-white">{row.name}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                      {row.totalPredictions}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sky-400 tabular-nums">
                      {row.correctPredictions}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-sm font-bold text-emerald-400 tabular-nums">
                      {row.totalPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

