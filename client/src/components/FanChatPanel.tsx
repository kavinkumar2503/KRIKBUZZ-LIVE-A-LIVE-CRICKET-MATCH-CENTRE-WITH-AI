import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { postChatMessageApi } from '../services/api';
import { formatTime, getErrorMessage } from '../utils/format';
import type { ChatMessage } from '../types';

interface FanChatPanelProps {
  matchId: string;
  messages: ChatMessage[];
  onSent?: (msg: ChatMessage) => void;
  heightClass?: string;
}

export const FanChatPanel: React.FC<FanChatPanelProps> = ({
  matchId,
  messages,
  onSent,
  heightClass = 'h-[360px]',
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user || sending) return;

    setSending(true);
    try {
      const saved = await postChatMessageApi(matchId, trimmed);
      setText('');
      onSent?.(saved);
    } catch (err) {
      showToast('error', getErrorMessage(err, 'Message could not be sent'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="glass-panel flex flex-col rounded-2xl">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-bold text-white">Live Fan Chat</h2>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
          <ShieldCheck className="h-3 w-3" />
          Moderated • 5/10s
        </span>
      </div>

      <div className={`flex-1 space-y-2.5 overflow-y-auto px-4 py-3 ${heightClass}`}>
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-slate-400">
            Be the first fan to drop a reaction!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.userId;
            return (
              <div
                key={m.id}
                className={`rounded-xl border px-3 py-2 text-xs animate-ball-in ${
                  isMine
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-slate-800/80 bg-slate-900/55'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {m.userName}
                    {isMine && <span className="ml-1 text-[10px] text-emerald-400">(you)</span>}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {formatTime(m.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-slate-200 leading-relaxed break-words">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-slate-800/80 p-3">
        {user ? (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="React to the match..."
              className="flex-1 rounded-xl border border-slate-700/70 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500/60"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        ) : (
          <div className="text-center text-xs text-slate-400">
            <Link to="/login" className="font-semibold text-emerald-400 underline hover:text-emerald-300">
              Sign in
            </Link>{' '}
            to join the live fan chat.
          </div>
        )}
      </div>
    </div>
  );
};

