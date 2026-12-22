import React from 'react';
import { Activity, Flame, Target, Trophy } from 'lucide-react';
import type { MatchItem, ScoreboardSnapshot } from '../types';
import { BallBadge } from './BallBadge';
import { ScoreboardSkeleton } from './Skeletons';

interface ScoreboardProps {
  match: MatchItem | null;
  scoreboard: ScoreboardSnapshot | null;
  isLoading: boolean;
  compact?: boolean;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({
  match,
  scoreboard,
  isLoading,
  compact = false,
}) => {
  if (isLoading && !scoreboard) {
    return <ScoreboardSkeleton />;
  }

  if (!scoreboard || !match) {
    return (
      <div className="glass-panel rounded-2xl p-6 text-center text-sm text-slate-400">
        Live match data is currently unavailable.
      </div>
    );
  }

  const inningsLabel =
    scoreboard.currentInnings === 1 ? '1ST INNINGS' : '2ND INNINGS • CHASE';

  const statusText =
    scoreboard.status === 'completed'
      ? scoreboard.result ?? 'MATCH COMPLETED'
      : scoreboard.target !== null && scoreboard.requiredRuns !== null
        ? `Need ${scoreboard.requiredRuns} runs to win`
        : `${match.format} • Cycle #${scoreboard.cycle}`;

  return (
    <section
      aria-label="Live Match Scoreboard"
      className="glass-panel relative overflow-hidden rounded-2xl border border-slate-700/50"
    >
      {/* Subtle electric stadium ambient glow */}
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-48 w-48 rounded-full bg-sky-500/10 blur-3xl" />

      <div className={`relative ${compact ? 'p-4' : 'p-5 sm:p-6'}`}>
        {/* Match Meta Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 live-dot" />
              {scoreboard.status === 'completed' ? 'RESULT' : inningsLabel}
            </span>
            <span className="font-medium text-slate-300">{match.name}</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            SEQ #{scoreboard.lastSeq}
          </span>
        </div>

        {/* Main Score Row */}
        <div className="mt-4 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                {scoreboard.battingTeam}
              </h1>
              <span className="text-xs font-medium text-slate-400">
                vs {scoreboard.bowlingTeam}
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <span
                data-testid="live-score"
                className={`font-mono font-extrabold tracking-tight text-white tabular-nums ${
                  compact ? 'text-4xl' : 'text-4xl sm:text-5xl'
                }`}
              >
                {scoreboard.runs}/{scoreboard.wickets}
              </span>
              <span
                data-testid="live-overs"
                className="font-mono text-lg font-semibold text-emerald-400 tabular-nums sm:text-xl"
              >
                ({scoreboard.overs} / {scoreboard.oversPerInnings})
              </span>
            </div>

            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300 sm:text-sm">
              {scoreboard.status === 'completed' ? (
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
              ) : scoreboard.target !== null ? (
                <Target className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
              )}
              <span>{statusText}</span>
            </p>
          </div>

          {/* Broadcast Stat Tiles */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:min-w-[380px]">
            <div className="rounded-xl border border-slate-700/50 bg-slate-900/65 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Run Rate
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                {scoreboard.runRate.toFixed(2)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/50 bg-slate-900/65 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {scoreboard.target !== null ? 'Target / RRR' : 'Extras'}
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-white tabular-nums">
                {scoreboard.target !== null
                  ? `${scoreboard.target}${scoreboard.requiredRunRate !== null ? ` (${scoreboard.requiredRunRate.toFixed(1)})` : ''}`
                  : scoreboard.extras}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/50 bg-slate-900/65 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Fours
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-sky-400 tabular-nums">
                {scoreboard.fours}
              </div>
            </div>

            <div className="rounded-xl border border-slate-700/50 bg-slate-900/65 px-3 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Sixes
              </div>
              <div className="mt-0.5 flex items-center gap-1 font-mono text-lg font-bold text-emerald-300 tabular-nums">
                <Flame className="h-3.5 w-3.5 text-emerald-400" />
                {scoreboard.sixes}
              </div>
            </div>
          </div>
        </div>

        {/* Innings 1 mini line during chase */}
        {scoreboard.currentInnings === 2 && scoreboard.innings1 && (
          <div className="mt-3 text-xs text-slate-400">
            1st Innings:{' '}
            <span className="font-semibold text-slate-200">{scoreboard.innings1.battingTeam}</span>{' '}
            <span className="font-mono text-slate-200 tabular-nums">
              {scoreboard.innings1.runs}/{scoreboard.innings1.wickets} ({scoreboard.innings1.overs})
            </span>
          </div>
        )}

        {/* Current Batters / Bowler + Recent Balls */}
        {!compact && (
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 lg:grid-cols-12">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-6">
              {scoreboard.currentBatters.length > 0 ? (
                scoreboard.currentBatters.map((batter, idx) => (
                  <div
                    key={batter.name}
                    className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">
                        {batter.name}
                        {idx === 0 && (
                          <span className="ml-1 text-emerald-400" title="At crease">
                            *
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {batter.fours}×4 • {batter.sixes}×6 • SR {batter.strikeRate}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <span className="text-sm font-bold text-white">{batter.runs}</span>
                      <span className="ml-1 text-[11px] text-slate-400">({batter.balls})</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="col-span-2 rounded-xl border border-slate-800/70 bg-slate-900/40 px-3 py-2 text-xs text-slate-400">
                  Waiting for opening batters...
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between gap-2 lg:col-span-6">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Bowler:{' '}
                  <strong className="text-slate-200">
                    {scoreboard.currentBowler?.name ?? 'TBD'}
                  </strong>
                </span>
                {scoreboard.currentBowler && (
                  <span className="font-mono tabular-nums text-slate-300">
                    {scoreboard.currentBowler.overs}ov • {scoreboard.currentBowler.wickets}/
                    {scoreboard.currentBowler.runsConceded} (Econ {scoreboard.currentBowler.economy})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                  Last {scoreboard.recentBalls.length || 0}
                </span>
                {scoreboard.recentBalls.length === 0 ? (
                  <span className="text-xs text-slate-500">No deliveries yet</span>
                ) : (
                  scoreboard.recentBalls.map((rb) => (
                    <BallBadge
                      key={rb.seq}
                      label={rb.label}
                      runs={rb.runs}
                      wicket={rb.wicket}
                      extraType={rb.extraType}
                      size="sm"
                    />
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

