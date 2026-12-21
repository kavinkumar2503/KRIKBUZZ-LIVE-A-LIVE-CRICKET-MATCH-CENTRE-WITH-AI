import React, { useState } from 'react';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import { askMatchApi } from '../services/api';
import { getErrorMessage } from '../utils/format';

interface QnaEntry {
  id: string;
  question: string;
  answer: string;
  grounded: boolean;
  source: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'How many wickets have fallen?',
  'How many sixes have been hit?',
  'What happened in the last over?',
];

export const AskMatchPanel: React.FC<{ matchId: string; heightClass?: string }> = ({
  matchId,
  heightClass = 'h-[360px]',
}) => {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [history, setHistory] = useState<QnaEntry[]>([]);

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    try {
      const res = await askMatchApi(matchId, trimmed);
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: trimmed,
          answer: res.answer,
          grounded: res.grounded,
          source: res.source,
        },
      ]);
      setQuestion('');
    } catch (err) {
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: trimmed,
          answer: getErrorMessage(err, 'Could not answer right now.'),
          grounded: false,
          source: 'error',
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="glass-panel flex flex-col rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Ask the Match AI</h2>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          DB-Grounded
        </span>
      </div>

      <div className={`flex-1 space-y-3 overflow-y-auto px-4 py-3 ${heightClass}`}>
        {history.length === 0 ? (
          <div className="space-y-3 py-4">
            <div className="text-center">
              <Bot className="mx-auto mb-2 h-8 w-8 text-emerald-400/80" />
              <p className="text-xs text-slate-300 font-medium">
                Ask factual questions verified against live PostgreSQL match data.
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Unsupported questions are refused instead of hallucinated.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 pt-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void submitQuestion(s)}
                  className="rounded-full border border-slate-700/70 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="space-y-2 animate-ball-in">
              <div className="flex items-start justify-end gap-2">
                <div className="max-w-[85%] rounded-xl border border-slate-700/70 bg-slate-800/80 px-3 py-2 text-xs text-white">
                  {item.question}
                </div>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-700 text-slate-200">
                  <User className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="flex items-start gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                  <Bot className="h-3.5 w-3.5" />
                </span>
                <div className="max-w-[88%] rounded-xl border border-emerald-500/25 bg-emerald-950/35 px-3 py-2 text-xs text-slate-100">
                  <p className="leading-relaxed">{item.answer}</p>
                  <div className="mt-1.5 text-[10px] text-slate-400">
                    {item.source === 'backend_calculation'
                      ? 'Verified backend stat'
                      : item.source === 'gemini_grounded'
                        ? 'Gemini AI (DB-grounded)'
                        : item.source === 'refused'
                          ? 'Out of scope / refused'
                          : 'Error'}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-slate-800/80 p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="e.g. Who is the top scorer?"
            className="flex-1 rounded-xl border border-slate-700/70 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500/60"
          />
          <button
            type="submit"
            disabled={asking || question.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {asking ? '...' : 'Ask'}
          </button>
        </form>
      </div>
    </div>
  );
};

