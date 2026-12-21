import React, { useState } from 'react';
import { useMatchContext } from '../context/MatchContext';
import { Scoreboard } from '../components/Scoreboard';
import type { InningsSummary } from '../types';

const InningsCard: React.FC<{ innings: InningsSummary }> = ({ innings }) => (
  <div className="glass-panel overflow-hidden rounded-2xl">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/50 px-5 py-3.5">
      <div>
        <h3 className="text-sm font-bold text-white">{innings.battingTeam} Innings</h3>
        <p className="text-[11px] text-slate-400">vs {innings.bowlingTeam}</p>
      </div>
      <div className="text-right font-mono tabular-nums">
        <span className="text-lg font-extrabold text-white">
          {innings.runs}/{innings.wickets}
        </span>
        <span className="ml-2 text-xs text-emerald-400">({innings.overs} ov)</span>
        <div className="text-[10px] text-slate-400">RR: {innings.runRate.toFixed(2)}</div>
      </div>
    </div>

    {/* Batting table */}
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400">
          <tr>
            <th className="px-4 py-2.5">Batter</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-3 py-2.5 text-right">R</th>
            <th className="px-3 py-2.5 text-right">B</th>
            <th className="px-3 py-2.5 text-right">4s</th>
            <th className="px-3 py-2.5 text-right">6s</th>
            <th className="px-4 py-2.5 text-right">SR</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/50">
          {innings.batters.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                No batting data yet.
              </td>
            </tr>
          ) : (
            innings.batters.map((b) => (
              <tr key={b.name} className="hover:bg-slate-800/30">
                <td className="px-4 py-2.5 font-semibold text-white whitespace-nowrap">{b.name}</td>
                <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                  {b.isOut ? b.dismissal : <span className="text-emerald-400">not out</span>}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-white tabular-nums">
                  {b.runs}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                  {b.balls}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-sky-400 tabular-nums">
                  {b.fours}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-emerald-400 tabular-nums">
                  {b.sixes}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                  {b.strikeRate.toFixed(1)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>

    {/* Extras Breakdown */}
    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-800/70 bg-slate-900/40 px-4 py-2 text-xs">
      <span className="font-semibold text-slate-300">Extras</span>
      <span className="font-mono text-slate-300 tabular-nums">
        <strong>{innings.extras.total}</strong>{' '}
        <span className="text-slate-400">
          (wd {innings.extras.wides}, nb {innings.extras.noBalls}, b {innings.extras.byes}, lb{' '}
          {innings.extras.legByes})
        </span>
      </span>
    </div>

    {/* Bowling table */}
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-800/80 bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400">
          <tr>
            <th className="px-4 py-2.5">Bowler</th>
            <th className="px-3 py-2.5 text-right">O</th>
            <th className="px-3 py-2.5 text-right">R</th>
            <th className="px-3 py-2.5 text-right">W</th>
            <th className="px-3 py-2.5 text-right">Wd</th>
            <th className="px-3 py-2.5 text-right">Nb</th>
            <th className="px-4 py-2.5 text-right">Econ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/50">
          {innings.bowlers.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                No bowling data yet.
              </td>
            </tr>
          ) : (
            innings.bowlers.map((bw) => (
              <tr key={bw.name} className="hover:bg-slate-800/30">
                <td className="px-4 py-2.5 font-semibold text-white whitespace-nowrap">{bw.name}</td>
                <td className="px-3 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                  {bw.overs}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                  {bw.runsConceded}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-400 tabular-nums">
                  {bw.wickets}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-slate-400 tabular-nums">
                  {bw.wides}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-slate-400 tabular-nums">
                  {bw.noBalls}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-emerald-400 tabular-nums">
                  {bw.economy.toFixed(2)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  </div>
);

export const MatchDetailPage: React.FC = () => {
  const { match, scoreboard, isLoading } = useMatchContext();
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    scoreboard?.currentInnings === 2 ? 2 : 1
  );

  const inn1 = scoreboard?.innings1;
  const inn2 = scoreboard?.innings2;

  return (
    <div className="space-y-5">
      <Scoreboard match={match} scoreboard={scoreboard} isLoading={isLoading} compact />

      <div className="flex items-center gap-2">
        <button
          onClick={() => setSelectedInnings(1)}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            selectedInnings === 1
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-white'
          }`}
        >
          1st Innings {inn1 ? `(${inn1.runs}/${inn1.wickets})` : ''}
        </button>
        <button
          onClick={() => setSelectedInnings(2)}
          disabled={!inn2}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
            selectedInnings === 2
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-white'
          }`}
        >
          2nd Innings {inn2 ? `(${inn2.runs}/${inn2.wickets})` : '(Not started)'}
        </button>
      </div>

      {selectedInnings === 1 && inn1 && <InningsCard innings={inn1} />}
      {selectedInnings === 2 && inn2 && <InningsCard innings={inn2} />}
      {!inn1 && !isLoading && (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
          Scorecard will appear as soon as the first delivery is bowled.
        </div>
      )}
    </div>
  );
};

