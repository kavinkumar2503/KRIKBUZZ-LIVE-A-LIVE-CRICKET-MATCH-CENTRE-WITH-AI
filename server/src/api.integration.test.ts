import http from 'node:http';
import request from 'supertest';
import WebSocket from 'ws';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { prisma } from './config/db.js';
import { MatchWebSocketServer } from './websocket/wsServer.js';
import { recordDelivery, registerScoringBroadcaster } from './services/scoringService.js';
import { registerChatBroadcaster } from './services/chatService.js';
import { resetChatRateLimits } from './middleware/rateLimit.js';

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

async function canConnectDb(): Promise<boolean> {
  if (!hasDatabaseUrl) return false;
  try {
    await prisma.match.count();
    return true;
  } catch {
    return false;
  }
}

const dbReady = await canConnectDb();

if (!dbReady) {
  console.warn(
    '[api.integration.test] Skipping DB/WS integration tests because PostgreSQL is not reachable at DATABASE_URL.'
  );
}

const suite = dbReady ? describe : describe.skip;

function waitForMessages(ws: WebSocket, predicate: (msgs: any[]) => boolean, timeoutMs = 4000) {
  return new Promise<any[]>((resolve, reject) => {
    const received: any[] = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for WS messages. Received: ${JSON.stringify(received)}`));
    }, timeoutMs);

    ws.on('message', (raw) => {
      received.push(JSON.parse(raw.toString()));
      if (predicate(received)) {
        clearTimeout(timer);
        resolve(received);
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

suite('KRIKBUZZ LIVE API & WebSocket Integration Tests', () => {
  const TEST_MATCH_ID = 'test-match';
  let server: http.Server;
  let wsServer: MatchWebSocketServer;
  let wsBaseUrl: string;
  let app: ReturnType<typeof createApp>;

  let fanToken = '';
  let fan2Token = '';
  let adminToken = '';

  beforeAll(async () => {
    app = createApp();
    server = http.createServer(app);
    wsServer = new MatchWebSocketServer(server);

    registerScoringBroadcaster({
      broadcastBall: (matchId, payload) => wsServer.broadcastBall(matchId, payload),
      broadcastCommentary: (matchId, payload) => wsServer.broadcastCommentary(matchId, payload),
      broadcastLeaderboard: (matchId, leaderboard) =>
        wsServer.broadcastLeaderboard(matchId, leaderboard),
    });

    registerChatBroadcaster((matchId, message) => {
      wsServer.broadcastChat(matchId, message);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws`;
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.user.deleteMany({
      where: {
        email: { in: ['itest-fan1@test.local', 'itest-fan2@test.local', 'itest-admin@test.local'] },
      },
    });
    await prisma.$disconnect();
    await wsServer.close();
    server.close();
  });

  beforeEach(async () => {
    resetChatRateLimits();
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.user.deleteMany({
      where: {
        email: { in: ['itest-fan1@test.local', 'itest-fan2@test.local', 'itest-admin@test.local'] },
      },
    });

    await prisma.match.create({
      data: {
        id: TEST_MATCH_ID,
        name: 'Test XI vs Demo XI',
        status: 'live',
        format: 'T20',
        oversPerInnings: 2,
        currentCycle: 1,
        currentInnings: 1,
        teamA: 'Test XI',
        teamB: 'Demo XI',
        battingTeam: 'Test XI',
        bowlingTeam: 'Demo XI',
      },
    });

    const signup1 = await request(app).post('/api/auth/signup').send({
      email: 'itest-fan1@test.local',
      password: 'password123',
      name: 'Alpha Fan',
      role: 'admin', // Must be ignored!
    });
    expect(signup1.status).toBe(201);
    expect(signup1.body.user.role).toBe('fan');
    fanToken = signup1.body.token;

    const signup2 = await request(app).post('/api/auth/signup').send({
      email: 'itest-fan2@test.local',
      password: 'password123',
      name: 'Beta Fan',
    });
    expect(signup2.status).toBe(201);
    fan2Token = signup2.body.token;

    const adminSignup = await request(app).post('/api/auth/signup').send({
      email: 'itest-admin@test.local',
      password: 'password123',
      name: 'Match Admin',
    });
    await prisma.user.update({
      where: { id: adminSignup.body.user.id },
      data: { role: 'admin' },
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'itest-admin@test.local',
      password: 'password123',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;
  });

  it('GET /api/health returns {"status":"ok"}', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('handles duplicate signup (409) and invalid login (401)', async () => {
    const dup = await request(app).post('/api/auth/signup').send({
      email: 'itest-fan1@test.local',
      password: 'password123',
      name: 'Duplicate',
    });
    expect(dup.status).toBe(409);

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'itest-fan1@test.local',
      password: 'wrong-password',
    });
    expect(badLogin.status).toBe(401);

    const unauthMe = await request(app).get('/api/auth/me');
    expect(unauthMe.status).toBe(401);

    const okMe = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(okMe.status).toBe(200);
    expect(okMe.body.user.email).toBe('itest-fan1@test.local');
  });

  it('enforces fan/admin permissions on POST /api/matches/:id/simulate', async () => {
    const unauth = await request(app).post(`/api/matches/${TEST_MATCH_ID}/simulate`).send({
      action: 'step',
    });
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/simulate`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'step' });
    expect(forbidden.status).toBe(403);

    const allowed = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'step', outcome: 'four' });
    expect(allowed.status).toBe(200);
    expect(allowed.body.result.ball.runs).toBe(4);
    expect(allowed.body.result.ball.seq).toBe(1);
  });

  it('retrieves matches and ball history filtered by since=<seq>', async () => {
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 1,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'S. Gill',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 4,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'S. Gill',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'S. Gill',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });

    const matchesRes = await request(app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.some((m: any) => m.id === TEST_MATCH_ID)).toBe(true);

    const sinceRes = await request(app).get(`/api/matches/${TEST_MATCH_ID}/balls?since=1`);
    expect(sinceRes.status).toBe(200);
    expect(sinceRes.body.balls.map((b: any) => b.seq)).toEqual([2, 3]);
  });

  it('broadcasts live balls and replays missed balls in order on WS reconnect without duplicates', async () => {
    // Seed 3 deliveries before WS reconnects with since=1
    for (const runs of [1, 2, 4]) {
      await recordDelivery({
        matchId: TEST_MATCH_ID,
        runs,
        extras: 0,
        extraType: null,
        wicket: false,
        dismissalType: null,
        batsman: 'R. Sharma',
        nonStriker: 'S. Gill',
        bowler: 'M. Starc',
        skipAiCommentary: true,
      });
    }

    const ws = new WebSocket(`${wsBaseUrl}?matchId=${TEST_MATCH_ID}&since=1`);
    const replayPromise = waitForMessages(ws, (msgs) =>
      msgs.some((m) => m.type === 'replay_complete')
    );

    const replayed = await replayPromise;
    const replayedSeqs = replayed.filter((m) => m.type === 'ball').map((m) => m.seq);
    expect(replayedSeqs).toEqual([2, 3]);

    // Now send a live delivery and ensure client gets seq 4 with no duplicates
    const livePromise = waitForMessages(ws, (msgs) =>
      msgs.some((m) => m.type === 'ball' && m.seq === 4)
    );
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'S. Gill',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });

    const liveMsgs = await livePromise;
    expect(liveMsgs.filter((m) => m.type === 'ball' && m.seq === 4)).toHaveLength(1);
    ws.close();
  });

  it('supports prediction submission, duplicate/lock rejection, scoring, leaderboard, and innings transition', async () => {
    // Fan 1 predicts 6-10 for over 0; Fan 2 predicts 11+ for over 0
    const p1 = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(p1.status).toBe(201);

    // Duplicate prediction rejected with 409
    const dup = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });
    expect(dup.status).toBe(409);

    const p2 = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/predictions`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 0, bucket: '11+' });
    expect(p2.status).toBe(201);

    // Bowl first ball (1 run) -> over 0 is now LOCKED
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 1,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'S. Gill',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });

    const lockedAttempt = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/predictions`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });
    expect(lockedAttempt.status).toBe(409);

    // Finish over 0 with 5 more legal balls (total = 1 + 1 + 2 + 1 + 1 + 1 = 7 runs -> bucket 6-10)
    // Include a wide to verify it doesn't count as a legal ball!
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 1,
      extras: 1,
      extraType: 'wide',
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'S. Gill',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });
    for (const runs of [1, 2, 1, 1, 1]) {
      await recordDelivery({
        matchId: TEST_MATCH_ID,
        runs,
        extras: 0,
        extraType: null,
        wicket: false,
        dismissalType: null,
        batsman: 'R. Sharma',
        nonStriker: 'S. Gill',
        bowler: 'M. Starc',
        skipAiCommentary: true,
      });
    }

    // Check leaderboard: Alpha Fan exact (10 pts), Beta Fan adjacent (3 pts)
    const lbRes = await request(app).get(`/api/matches/${TEST_MATCH_ID}/leaderboard`);
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toHaveLength(2);
    expect(lbRes.body.leaderboard[0]).toMatchObject({
      rank: 1,
      name: 'Alpha Fan',
      totalPoints: 10,
      correctPredictions: 1,
    });
    expect(lbRes.body.leaderboard[1]).toMatchObject({
      rank: 2,
      name: 'Beta Fan',
      totalPoints: 3,
      correctPredictions: 0,
    });

    // Finish over 1 (6 legal balls) to trigger innings transition (oversPerInnings = 2)
    let transitionResult;
    for (let i = 0; i < 6; i++) {
      transitionResult = await recordDelivery({
        matchId: TEST_MATCH_ID,
        runs: 2,
        extras: 0,
        extraType: null,
        wicket: false,
        dismissalType: null,
        batsman: 'S. Gill',
        nonStriker: 'R. Sharma',
        bowler: 'P. Cummins',
        skipAiCommentary: true,
      });
    }
    expect(transitionResult?.inningsEnded).toBe(true);
    expect(transitionResult?.scoreboard.currentInnings).toBe(2);
    expect(transitionResult?.scoreboard.target).toBe(21); // 8 + 12 + 1
  });

  it('enforces chat moderation (422) without broadcasting and rate limit (5/10s -> 429)', async () => {
    const ws = new WebSocket(`${wsBaseUrl}?matchId=${TEST_MATCH_ID}`);
    await new Promise<void>((resolve) => ws.on('open', () => resolve()));

    try {
      const receivedChat: string[] = [];
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'chat') receivedChat.push(msg.message.text);
      });

      // Abusive message must return 422 and NOT broadcast
      const blocked = await request(app)
        .post(`/api/matches/${TEST_MATCH_ID}/chat`)
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: 'you are an asshole go kill yourself' });
      expect(blocked.status).toBe(422);

      // Clean message must succeed (201) and broadcast
      const clean = await request(app)
        .post(`/api/matches/${TEST_MATCH_ID}/chat`)
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: 'What a fantastic six!' });
      expect(clean.status).toBe(201);

      await new Promise((r) => setTimeout(r, 150));
      expect(receivedChat).toContain('What a fantastic six!');
      expect(receivedChat.some((t) => t.includes('asshole'))).toBe(false);

      // Rate limit: 5 messages per 10 seconds per user -> 6th returns 429
      resetChatRateLimits();
      for (let i = 1; i <= 5; i++) {
        const ok = await request(app)
          .post(`/api/matches/${TEST_MATCH_ID}/chat`)
          .set('Authorization', `Bearer ${fan2Token}`)
          .send({ text: `Clean message ${i}` });
        expect(ok.status).toBe(201);
      }
      const limited = await request(app)
        .post(`/api/matches/${TEST_MATCH_ID}/chat`)
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ text: 'Message 6 should be limited' });
      expect(limited.status).toBe(429);
    } finally {
      ws.terminate();
    }
  });

  it('answers factual Ask the Match questions from DB and refuses unsupported ones', async () => {
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 6,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'V. Kohli',
      nonStriker: 'R. Sharma',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });
    await recordDelivery({
      matchId: TEST_MATCH_ID,
      runs: 4,
      extras: 0,
      extraType: null,
      wicket: false,
      dismissalType: null,
      batsman: 'R. Sharma',
      nonStriker: 'V. Kohli',
      bowler: 'M. Starc',
      skipAiCommentary: true,
    });

    const topScorer = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/ask`)
      .send({ question: 'Who is the top scorer?' });
    expect(topScorer.status).toBe(200);
    expect(topScorer.body.grounded).toBe(true);
    expect(topScorer.body.answer).toContain('V. Kohli');
    expect(topScorer.body.answer).toContain('6');

    const sixes = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/ask`)
      .send({ question: 'How many sixes have been hit?' });
    expect(sixes.status).toBe(200);
    expect(sixes.body.answer).toContain('1 six');

    const refused = await request(app)
      .post(`/api/matches/${TEST_MATCH_ID}/ask`)
      .send({ question: 'What is the weather forecast and stadium capacity tomorrow?' });
    expect(refused.status).toBe(200);
    expect(refused.body.grounded).toBe(false);
    expect(refused.body.source).toBe('refused');
  });
});

