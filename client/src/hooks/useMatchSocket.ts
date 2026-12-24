import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildWsUrl,
  getBallsSinceApi,
  getChatHistoryApi,
  getLeaderboardApi,
  getMatchDetailApi,
} from '../services/api';
import { loadSnapshot, saveSnapshot } from '../utils/offlineSnapshot';
import type {
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchItem,
  ScoreboardSnapshot,
  WsStatus,
} from '../types';

export interface LiveMatchState {
  match: MatchItem | null;
  scoreboard: ScoreboardSnapshot | null;
  balls: BallEvent[];
  chatMessages: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  wsStatus: WsStatus;
  lastSeq: number;
  isLoading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  appendChatMessage: (msg: ChatMessage) => void;
}

/**
 * Unified live match data & WebSocket hook with:
 * - Initial REST hydration from PostgreSQL
 * - Native WebSocket streaming at /ws?matchId=<id>&since=<seq>
 * - Automatic exponential reconnect & missed-ball replay without duplicates
 * - Async AI commentary patch updates
 * - Real-time fan chat & leaderboard updates
 */
export function useLiveMatch(matchId = 'demo'): LiveMatchState {
  const [match, setMatch] = useState<MatchItem | null>(null);
  const [scoreboard, setScoreboard] = useState<ScoreboardSnapshot | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [wsStatus, setWsStatus] = useState<WsStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef(0);
  const unmountedRef = useRef(false);

  const mergeBall = useCallback((ball: BallEvent, nextScoreboard?: ScoreboardSnapshot) => {
    if (nextScoreboard) {
      setScoreboard(nextScoreboard);
    }

    if (seenSeqsRef.current.has(ball.seq)) {
      return;
    }
    seenSeqsRef.current.add(ball.seq);

    if (ball.seq > lastSeqRef.current) {
      lastSeqRef.current = ball.seq;
      setLastSeq(ball.seq);
    }

    setBalls((prev) => {
      const merged = [ball, ...prev];
      // Keep newest-first ordered strictly by sequence descending
      merged.sort((a, b) => b.seq - a.seq);
      return merged.slice(0, 250);
    });
  }, []);

  const appendChatMessage = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev.slice(-99), msg];
    });
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const detail = await getMatchDetailApi(matchId);
      // The newest 250 deliveries, not the oldest stored ones
      const since = Math.max(0, (detail.scoreboard.lastSeq || 0) - 250);
      const [historyBalls, chat, lb] = await Promise.all([
        getBallsSinceApi(matchId, since, 500),
        getChatHistoryApi(matchId, 60),
        getLeaderboardApi(matchId),
      ]);

      if (unmountedRef.current) return;

      setMatch(detail.match);
      setScoreboard(detail.scoreboard);
      setChatMessages(chat);
      setLeaderboard(lb);

      const seen = new Set<number>();
      let maxSeq = detail.scoreboard.lastSeq || 0;
      for (const b of historyBalls) {
        seen.add(b.seq);
        if (b.seq > maxSeq) maxSeq = b.seq;
      }
      seenSeqsRef.current = seen;
      lastSeqRef.current = maxSeq;
      setLastSeq(maxSeq);

      const sortedDesc = [...historyBalls].sort((a, b) => b.seq - a.seq).slice(0, 250);
      setBalls(sortedDesc);
      setError(null);
    } catch (err) {
      if (unmountedRef.current) return;
      const saved = loadSnapshot(matchId);
      if (saved) {
        setMatch(saved.match);
        setScoreboard(saved.scoreboard);
        setBalls(saved.balls);
        seenSeqsRef.current = new Set(saved.balls.map((b) => b.seq));
        lastSeqRef.current = saved.scoreboard.lastSeq || 0;
        setLastSeq(lastSeqRef.current);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to connect to live match server');
      }
    } finally {
      if (!unmountedRef.current) setIsLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    unmountedRef.current = false;
    seenSeqsRef.current = new Set();
    lastSeqRef.current = 0;

    const connectWebSocket = () => {
      if (unmountedRef.current) return;
      const since = lastSeqRef.current;
      setWsStatus(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(buildWsUrl(matchId, since));
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setWsStatus(since > 0 ? 'replaying' : 'live');
      };

      ws.onmessage = (event) => {
        if (unmountedRef.current) return;
        try {
          const payload = JSON.parse(event.data as string);
          if (payload.type === 'ball') {
            const { type: _t, scoreboard: incomingSb, ...ballData } = payload;
            mergeBall(ballData as BallEvent, incomingSb as ScoreboardSnapshot | undefined);
          } else if (payload.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === payload.seq
                  ? { ...b, commentary: payload.commentary, aiGenerated: payload.aiGenerated }
                  : b
              )
            );
          } else if (payload.type === 'chat' && payload.message) {
            appendChatMessage(payload.message as ChatMessage);
          } else if (payload.type === 'leaderboard' && Array.isArray(payload.leaderboard)) {
            setLeaderboard(payload.leaderboard as LeaderboardEntry[]);
          } else if (payload.type === 'replay_complete') {
            setWsStatus('live');
            // Replayed balls carry no scoreboard, so fetch it once after the replay
            if (payload.replayedCount > 0) {
              void getMatchDetailApi(matchId)
                .then((d) => {
                  if (!unmountedRef.current) {
                    setMatch(d.match);
                    setScoreboard(d.scoreboard);
                  }
                })
                .catch(() => {});
            }
            if (typeof payload.lastSeq === 'number' && payload.lastSeq > lastSeqRef.current) {
              lastSeqRef.current = payload.lastSeq;
              setLastSeq(payload.lastSeq);
            }
          }
        } catch {
          // Ignore malformed frames safely
        }
      };

      ws.onerror = () => {
        // Close event will trigger reconnection
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        setWsStatus('reconnecting');
        const delay = Math.min(1000 * 2 ** reconnectAttemptRef.current, 10000);
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connectWebSocket, delay);
      };
    };

    void (async () => {
      await refreshAll();
      if (!unmountedRef.current) {
        connectWebSocket();
      }
    })();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [matchId, refreshAll, mergeBall, appendChatMessage]);

  // Keep the latest scorecard for offline use
  useEffect(() => {
    if (match && scoreboard) saveSnapshot(matchId, { match, scoreboard, balls: balls.slice(0, 30) });
  }, [matchId, match, scoreboard, balls]);

  // Reload everything when the network returns
  useEffect(() => {
    const reload = () => void refreshAll();
    window.addEventListener('online', reload);
    return () => window.removeEventListener('online', reload);
  }, [refreshAll]);

  return {
    match,
    scoreboard,
    balls,
    chatMessages,
    leaderboard,
    wsStatus,
    lastSeq,
    isLoading,
    error,
    refreshAll,
    appendChatMessage,
  };
}

