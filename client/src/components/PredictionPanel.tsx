import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getMyPredictionsApi, submitPredictionApi } from '../services/api';
import { getErrorMessage } from '../utils/format';
import type { PredictionBucket, PredictionItem, ScoreboardSnapshot } from '../types';

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5', hint: 'Tight over' },
  { value: '6-10', label: '6–10', hint: 'Steady over' },
  { value: '11+', label: '11+', hint: 'Big over' },
];

interface PredictionPanelProps {
  matchId: string;
  scoreboard: ScoreboardSnapshot | null;
  onPredicted?: () => void;
  showHistory?: boolean;
}

export const PredictionPanel: React.FC<PredictionPanelProps> = ({
  matchId,
  scoreboard,
  onPredicted,
  showHistory = false,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [myPredictions, setMyPredictions] = useState<PredictionItem[]>([]);

  const loadMine = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const list = await getMyPredictionsApi(matchId);
      setMyPredictions(list);
    } catch {
      // Ignore silently on panel refresh
    }
  }, [matchId, user]);

  useEffect(() => {
    void loadMine();
  }, [loadMine, scoreboard?.currentOver, scoreboard?.currentInnings]);

  const openTarget = scoreboard?.openPredictionOver;
  const alreadyPredicted = openTarget
    ? myPredictions.find(
        (p) => p.innings === openTarget.innings && p.over === openTarget.over
      )
    : null;

  const ballsLeftInCurrentOver = scoreboard
    ? Math.max(0, 6 - scoreboard.currentBallInOver)
    : 6;

  const handleSubmit = async () => {
    if (!openTarget || !user) return;
    setSubmitting(true);
    try {
      await submitPredictionApi(matchId, {
        innings: openTarget.innings,
        over: openTarget.over,
        bucket: selectedBucket,
      });
      showToast(
        'success',
        `Prediction locked: ${selectedBucket} runs in Over ${openTarget.displayOver}!`
      );
      await loadMine();
      onPredicted?.();
    } catch (err) {
      showToast('error', getErrorMessage(err, 'Could not submit prediction'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Predict the Over</h2>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
          10 pts exact • 3 adj
        </span>
      </div>

      <div className="p-4">
        {!openTarget ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-center text-xs text-slate-400">
            <Lock className="mx-auto mb-2 h-5 w-5 text-slate-500" />
            All overs for the current phase are locked or completed.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs">
              <div>
                <span className="text-slate-400">Next Open Over: </span>
                <span className="font-mono font-bold text-white">
                  Inn {openTarget.innings} • Over {openTarget.displayOver}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-400">
                <Clock className="h-3 w-3" />
                {openTarget.over === scoreboard?.currentOver ? 'Locks next ball' : `${ballsLeftInCurrentOver}b to lock`}
              </span>
            </div>

            {!user ? (
              <div className="mt-3 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-4 text-center text-xs text-slate-400">
                <Link
                  to="/login"
                  className="font-semibold text-emerald-400 hover:text-emerald-300 underline"
                >
                  Log in
                </Link>{' '}
                to predict runs in Over {openTarget.displayOver} and climb the leaderboard.
              </div>
            ) : alreadyPredicted ? (
              <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  Predicted <strong className="font-mono">{alreadyPredicted.bucket}</strong> runs
                  for Over {openTarget.displayOver}. Scoring updates automatically when the over ends!
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {BUCKETS.map((b) => {
                    const active = selectedBucket === b.value;
                    return (
                      <button
                        key={b.value}
                        type="button"
                        onClick={() => setSelectedBucket(b.value)}
                        className={`rounded-xl border px-2 py-2.5 text-center transition ${
                          active
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-white shadow-[0_0_16px_rgba(16,185,129,0.16)]'
                            : 'border-slate-700/60 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        <div className="font-mono text-sm font-bold">{b.label}</div>
                        <div className="mt-0.5 text-[10px] text-slate-400">{b.hint}</div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? 'Submitting...'
                    : `Lock Prediction: ${selectedBucket} (Over ${openTarget.displayOver})`}
                </button>
              </div>
            )}
          </>
        )}

        {showHistory && user && (
          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Your Predictions
            </h3>
            {myPredictions.length === 0 ? (
              <p className="text-xs text-slate-500">No predictions submitted yet in this cycle.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {myPredictions.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800/70 bg-slate-900/50 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-white">
                        Inn {p.innings} • Ov {p.displayOver}
                      </span>
                      <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
                        {p.bucket}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums">
                      {p.points === null ? (
                        <span className="text-amber-400">Pending</span>
                      ) : (
                        <span
                          className={
                            p.points === 10
                              ? 'font-bold text-emerald-400'
                              : p.points === 3
                                ? 'font-semibold text-sky-400'
                                : 'text-slate-500'
                          }
                        >
                          +{p.points} pts ({p.actualRuns}r)
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

