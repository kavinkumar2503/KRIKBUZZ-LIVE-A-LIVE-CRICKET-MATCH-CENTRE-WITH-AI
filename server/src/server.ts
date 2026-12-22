import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase, prisma } from './config/db.js';
import { MatchWebSocketServer } from './websocket/wsServer.js';
import { registerScoringBroadcaster } from './services/scoringService.js';
import { registerChatBroadcaster } from './services/chatService.js';
import { matchSimulator } from './simulator/matchSimulator.js';
import { logger } from './utils/logger.js';

const DEMO_MATCH_ID = 'demo';

async function ensureDemoMatchExists() {
  await prisma.match.upsert({
    where: { id: DEMO_MATCH_ID },
    update: {},
    create: {
      id: DEMO_MATCH_ID,
      name: 'India XI vs Australia XI — T20 Live',
      status: 'live',
      format: 'T20',
      oversPerInnings: env.SIMULATOR_OVERS_PER_INNINGS,
      currentCycle: 1,
      currentInnings: 1,
      teamA: 'India XI',
      teamB: 'Australia XI',
      battingTeam: 'India XI',
      bowlingTeam: 'Australia XI',
    },
  });
}

async function bootstrap() {
  await connectDatabase();
  logger.info('Connected to PostgreSQL database');

  await ensureDemoMatchExists();

  const app = createApp();
  const server = http.createServer(app);
  const wsServer = new MatchWebSocketServer(server);

  registerScoringBroadcaster({
    broadcastBall: (matchId, payload) => wsServer.broadcastBall(matchId, payload),
    getConnectedCount: (matchId) => wsServer.getConnectedCount(matchId),
    broadcastCommentary: (matchId, payload) => wsServer.broadcastCommentary(matchId, payload),
    broadcastLeaderboard: (matchId, leaderboard) => wsServer.broadcastLeaderboard(matchId, leaderboard),
  });

  registerChatBroadcaster((matchId, message) => {
    wsServer.broadcastChat(matchId, message);
  });

  server.listen(env.PORT, () => {
    logger.info(`KRIKBUZZ LIVE backend listening on http://localhost:${env.PORT}`);
    logger.info(`WebSocket endpoint ready at ws://localhost:${env.PORT}/ws?matchId=demo&since=0`);

    if (env.SIMULATOR_AUTO_START) {
      matchSimulator.start(DEMO_MATCH_ID, env.SIMULATOR_INTERVAL_MS);
    }
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    matchSimulator.stopAll();
    await wsServer.close();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

