import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Play,
  RefreshCw,
  Shield,
  Square,
  StepForward,
  Users,
} from 'lucide-react';
import { getAdminStatusApi, simulateActionApi } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useMatchContext } from '../context/MatchContext';
import { formatRelativeDate, getErrorMessage } from '../utils/format';
import type { AdminStatusResponse } from '../types';

const OUTCOMES = [
  { key: 'dot', label: '0 (Dot)' },
  { key: 'single', label: '1 Run' },
  { key: 'double', label: '2 Runs' },
  { key: 'four', label: 'FOUR' },
  { key: 'six', label: 'SIX' },
  { key: 'wicket', label: 'WICKET' },
  { key: 'wide', label: 'Wide' },
  { key: 'no_ball', label: 'No-Ball' },
  { key: 'bye', label: 'Bye' },
  { key: 'leg_bye', label: 'Leg-Bye' },
];

export const AdminPage: React.FC = () => {
  const { showToast } = useToast();
  const { scoreboard, refreshAll } = useMatchContext();
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const data = await getAdminStatusApi('demo');
      setStatus(data);
    } catch (err) {
      showToast('error', getErrorMessage(err, 'Failed to load admin status'));
    }
  }, [showToast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runAction = async (
    action: 'step' | 'start' | 'stop' | 'new_cycle',
    outcome?: string
  ) => {
    setBusy(true);
    try {
      await simulateActionApi('demo', { action, outcome });
      showToast(
        'success',
        outcome ? `Simulated ${outcome} delivery!` : `Action "${action}" executed.`
      );
      await Promise.all([loadStatus(), refreshAll()]);
    } catch (err) {
      showToast('error', getErrorMessage(err, 'Simulation action failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white">Admin Match Control</h1>
              <p className="text-xs text-slate-400">
                Protected simulation controls, AI status, and persisted audit trail.
              </p>
            </div>
          </div>
          <button
            onClick={() => void loadStatus()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {/* Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Simulator
            </div>
            <div
              className={`mt-1 text-sm font-bold ${
                status?.simulator.running ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {status?.simulator.running ? 'AUTO-RUNNING' : 'PAUSED'}
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              {status ? `${status.simulator.intervalMs}ms interval` : '—'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Bot className="h-3.5 w-3.5 text-sky-400" />
              Gemini AI
            </div>
            <div
              className={`mt-1 text-sm font-bold ${
                status?.gemini.configured ? 'text-emerald-400' : 'text-slate-300'
              }`}
            >
              {status?.gemini.configured ? 'ACTIVE' : 'FALLBACK MODE'}
            </div>
            <div className="font-mono text-[10px] text-slate-500 truncate">
              {status?.gemini.model ?? '—'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-indigo-400" />
              Users / Chat
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
              {status?.totals.users ?? 0}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {status?.totals.chatMessages ?? 0} msgs
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="text-[11px] text-slate-400">Balls / Picks</div>
            <div className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
              {status?.totals.balls ?? 0}{' '}
              <span className="text-xs font-normal text-slate-400">
                / {status?.totals.predictions ?? 0}
              </span>
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              {scoreboard ? `Score ${scoreboard.runs}/${scoreboard.wickets} (${scoreboard.overs})` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <h2 className="text-sm font-bold text-white">Simulator Actions</h2>

        <div className="flex flex-wrap gap-2.5">
          <button
            disabled={busy}
            onClick={() => void runAction('step')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <StepForward className="h-4 w-4" />
            Bowl Random Delivery
          </button>

          <button
            disabled={busy || Boolean(status?.simulator.running)}
            onClick={() => void runAction('start')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            Start Auto-Simulator
          </button>

          <button
            disabled={busy || !status?.simulator.running}
            onClick={() => void runAction('stop')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" />
            Pause Auto-Simulator
          </button>

          <button
            disabled={busy}
            onClick={() => void runAction('new_cycle')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25 disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Start New Match Cycle
          </button>
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold text-slate-400">
            Trigger Specific Delivery Event
          </div>
          <div className="flex flex-wrap gap-2">
            {OUTCOMES.map((o) => (
              <button
                key={o.key}
                disabled={busy}
                onClick={() => void runAction('step', o.key)}
                className="rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-40"
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="border-b border-slate-800/80 px-5 py-3">
          <h2 className="text-sm font-bold text-white">Admin Audit Log</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800/70 bg-slate-950/40 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Admin</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {!status || status.auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    No admin actions recorded yet.
                  </td>
                </tr>
              ) : (
                status.auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatRelativeDate(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-white whitespace-nowrap">{log.adminName}</td>
                    <td className="px-4 py-2.5 font-mono text-amber-300">{log.action}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                      {log.payload ?? '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

