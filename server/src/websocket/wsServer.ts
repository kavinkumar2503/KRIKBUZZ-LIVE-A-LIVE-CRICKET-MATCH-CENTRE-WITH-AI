import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { URL } from 'node:url';
import { getBallsSince, type FormattedBall } from '../services/matchService.js';
import type { ScoreboardSnapshot } from '../utils/cricket.js';
import type { FormattedChatMessage } from '../services/chatService.js';
import { logger } from '../utils/logger.js';

interface BallWsPayload extends FormattedBall {
  type: 'ball';
  scoreboard?: ScoreboardSnapshot;
}

interface CommentaryWsPayload {
  type: 'commentary';
  seq: number;
  matchId: string;
  commentary: string;
  aiGenerated: boolean;
}

interface ChatWsPayload {
  type: 'chat';
  matchId: string;
  message: FormattedChatMessage;
}

interface LeaderboardWsPayload {
  type: 'leaderboard';
  matchId: string;
  leaderboard: unknown[];
}

interface ReplayCompletePayload {
  type: 'replay_complete';
  matchId: string;
  lastSeq: number;
  replayedCount: number;
}

interface ConnectedPayload {
  type: 'connected';
  matchId: string;
  since: number;
}

type OutgoingPayload =
  | BallWsPayload
  | CommentaryWsPayload
  | ChatWsPayload
  | LeaderboardWsPayload
  | ReplayCompletePayload
  | ConnectedPayload;

interface ClientSession {
  ws: WebSocket;
  matchId: string;
  state: 'replaying' | 'live';
  buffer: OutgoingPayload[];
  isAlive: boolean;
}

const HEARTBEAT_INTERVAL_MS = 30_000;

export class MatchWebSocketServer {
  private wss: WebSocketServer;
  private clients = new Map<string, Set<ClientSession>>();
  private heartbeatTimer: NodeJS.Timeout;

  constructor(server: HttpServer) {
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req.url ?? '/ws');
    });

    // Heartbeat ping/pong to detect and clean up dead sockets
    this.heartbeatTimer = setInterval(() => {
      for (const set of this.clients.values()) {
        for (const client of set) {
          if (!client.isAlive) {
            set.delete(client);
            client.ws.terminate();
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, HEARTBEAT_INTERVAL_MS);

    this.wss.on('close', () => {
      clearInterval(this.heartbeatTimer);
    });

    logger.info('WebSocket server initialized at /ws');
  }

  private getClientSet(matchId: string): Set<ClientSession> {
    let set = this.clients.get(matchId);
    if (!set) {
      set = new Set<ClientSession>();
      this.clients.set(matchId, set);
    }
    return set;
  }

  private safeSend(ws: WebSocket, payload: OutgoingPayload): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  /**
   * Race-free replay / live handoff:
   * 1. Register client IMMEDIATELY in 'replaying' state with an empty buffer BEFORE awaiting DB.
   * 2. Any live broadcasts fired during the DB query are queued into client.buffer.
   * 3. Replay all persisted balls with seq > since in ascending order.
   * 4. Drain client.buffer skipping any ball with seq <= lastSentSeq (no duplicates, no loss).
   * 5. Atomically transition client.state to 'live' (no await between drain and flip).
   */
  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const matchId = parsedUrl.searchParams.get('matchId')?.trim() || 'demo';
    const sinceParam = parsedUrl.searchParams.get('since');
    const parsedSince = sinceParam !== null ? Number(sinceParam) : -1;
    const shouldReplay = Number.isFinite(parsedSince) && parsedSince >= 0;
    const since = shouldReplay ? Math.floor(parsedSince) : 0;

    const session: ClientSession = {
      ws,
      matchId,
      state: shouldReplay ? 'replaying' : 'live',
      buffer: [],
      isAlive: true,
    };

    const clientSet = this.getClientSet(matchId);
    clientSet.add(session);

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('close', () => {
      clientSet.delete(session);
      if (clientSet.size === 0) {
        this.clients.delete(matchId);
      }
    });

    ws.on('error', (err) => {
      logger.warn('WebSocket client error', { matchId, error: err.message });
      clientSet.delete(session);
    });

    this.safeSend(ws, { type: 'connected', matchId, since });

    if (!shouldReplay) {
      return;
    }

    try {
      let lastSentSeq = since;
      let replayedCount = 0;

      // Paginate through all missed balls so very large histories never truncate
      while (ws.readyState === WebSocket.OPEN) {
        const batch = await getBallsSince(matchId, lastSentSeq, 500);
        if (batch.length === 0) break;

        for (const ball of batch) {
          this.safeSend(ws, { type: 'ball', ...ball });
          lastSentSeq = ball.seq;
          replayedCount += 1;
        }

        if (batch.length < 500) break;
      }

      // Synchronous drain + atomic transition to 'live'
      if (ws.readyState === WebSocket.OPEN) {
        for (const buffered of session.buffer) {
          if (buffered.type === 'ball') {
            if (buffered.seq <= lastSentSeq) continue;
            lastSentSeq = buffered.seq;
          }
          this.safeSend(ws, buffered);
        }
        session.buffer = [];
        session.state = 'live';

        this.safeSend(ws, {
          type: 'replay_complete',
          matchId,
          lastSeq: lastSentSeq,
          replayedCount,
        });
      }
    } catch (err) {
      logger.warn('WebSocket replay failed', {
        matchId,
        since,
        error: err instanceof Error ? err.message : String(err),
      });
      if (ws.readyState === WebSocket.OPEN) {
        session.buffer = [];
        session.state = 'live';
        this.safeSend(ws, {
          type: 'replay_complete',
          matchId,
          lastSeq: since,
          replayedCount: 0,
        });
      }
    }
  }

  private broadcast(matchId: string, payload: OutgoingPayload): void {
    const clientSet = this.clients.get(matchId);
    if (!clientSet || clientSet.size === 0) return;

    for (const session of clientSet) {
      if (session.ws.readyState !== WebSocket.OPEN) {
        clientSet.delete(session);
        continue;
      }
      if (session.state === 'replaying') {
        session.buffer.push(payload);
      } else {
        this.safeSend(session.ws, payload);
      }
    }
  }

  public broadcastBall(
    matchId: string,
    ball: FormattedBall & { scoreboard?: ScoreboardSnapshot }
  ): void {
    this.broadcast(matchId, { type: 'ball', ...ball });
  }

  public broadcastCommentary(
    matchId: string,
    payload: { seq: number; matchId: string; commentary: string; aiGenerated: boolean }
  ): void {
    this.broadcast(matchId, { type: 'commentary', ...payload });
  }

  public broadcastChat(matchId: string, message: FormattedChatMessage): void {
    this.broadcast(matchId, { type: 'chat', matchId, message });
  }

  public broadcastLeaderboard(matchId: string, leaderboard: unknown[]): void {
    this.broadcast(matchId, { type: 'leaderboard', matchId, leaderboard });
  }

  public getConnectedCount(matchId?: string): number {
    if (matchId) return this.clients.get(matchId)?.size ?? 0;
    let total = 0;
    for (const set of this.clients.values()) total += set.size;
    return total;
  }

  public close(): Promise<void> {
    clearInterval(this.heartbeatTimer);
    return new Promise((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}

