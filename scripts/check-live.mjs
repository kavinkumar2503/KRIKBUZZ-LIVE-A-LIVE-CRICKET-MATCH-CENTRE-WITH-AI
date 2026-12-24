// Checks the API contract on a deployed site. Usage: node scripts/check-live.mjs https://your-site
const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!base) throw new Error('Pass the site address');
const wsBase = base.replace(/^http/, 'ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function call(path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json };
}

async function newFan() {
  const email = `check-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  const password = 'Check-pass-123';
  const signup = await call('/api/auth/signup', { body: { email, password, name: 'Checker' } });
  const login = await call('/api/auth/login', { body: { email, password } });
  return { signup, login, token: login.json?.token };
}

function listen(since) {
  const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=${since}`);
  const balls = [];
  const client = { ws, balls, ready: false };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'ball') balls.push({ seq: m.seq, at: Date.now() });
    if (m.type === 'replay_complete') client.ready = true;
  };
  ws.onerror = () => {};
  return client;
}

const health = await call('/api/health');
check('GET /api/health', health.json?.status === 'ok', `status ${health.status}`);

const fan = await newFan();
check('signup returns token and user', !!(fan.signup.json?.token && fan.signup.json?.user), `status ${fan.signup.status}`);
check('login returns token and user', !!(fan.token && fan.login.json?.user), `status ${fan.login.status}`);

const matches = await call('/api/matches');
check('GET /api/matches', matches.status === 200);

const all = (await call('/api/matches/demo/balls?since=0')).json?.balls ?? [];
const last = all.at(-1)?.seq ?? 0;
await sleep(4000);
const newer = (await call(`/api/matches/demo/balls?since=${last}`)).json?.balls ?? [];
check('balls?since returns newer balls only', newer.length > 0 && newer.every((b) => b.seq > last), `${all.length} stored, ${newer.length} new`);

const replay = listen(Math.max(0, last - 20));
const clients = Array.from({ length: 50 }, () => listen(last));
// Time the gap only for balls bowled after every client has finished connecting
const started = Date.now();
while (!clients.every((c) => c.ready) && Date.now() - started < 30000) await sleep(100);
console.log(`      ${clients.filter((c) => c.ready).length} of 50 clients connected in ${Date.now() - started} ms`);
const readySeq = Math.max(last, ...clients.map((c) => c.balls.at(-1)?.seq ?? 0));
await sleep(20000);
const seqs = replay.balls.map((b) => b.seq);
check('reconnect replays missed balls in order', seqs.length > 20 && seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1), `${seqs.length} balls`);

const common = Math.min(...clients.map((c) => c.balls.at(-1)?.seq ?? 0));
const times = new Map();
for (const c of clients) for (const b of c.balls) times.set(b.seq, [...(times.get(b.seq) ?? []), b.at]);
// Balls that existed before a client joined arrive as replay, so they are not timed
const full = [...times].filter(([seq]) => seq <= common);
const live = full.filter(([seq]) => seq > readySeq);
const spread = Math.max(0, ...live.map(([, t]) => Math.max(...t) - Math.min(...t)));
check('50 clients all get every ball', full.length > 0 && full.every(([, t]) => t.length === 50), `${full.length} balls`);
check('gap between fastest and slowest client under 1s', live.length > 0 && spread < 1000, `${spread} ms`);

const recent = (await call(`/api/matches/demo/balls?since=${last}`)).json?.balls ?? [];
const ai = recent.filter((b) => b.aiGenerated).length;
check('AI commentary is arriving', ai > 0, `${ai} of ${recent.length} recent balls`);
[replay, ...clients].forEach((c) => c.ws.close());

const scoreboard = (await call('/api/matches/demo')).json?.scoreboard ?? {};
const { currentInnings, currentOver } = scoreboard;
if (currentOver <= 17) {
  const body = { innings: currentInnings, over: currentOver + 2, bucket: '6-10' };
  const first = await call('/api/matches/demo/predictions', { token: fan.token, body });
  check('prediction accepted', first.status === 201, `status ${first.status}`);
  const second = await call('/api/matches/demo/predictions', { token: fan.token, body });
  check('double prediction refused', second.status === 409, `status ${second.status}`);
} else {
  console.log('SKIP  predictions (innings is nearly over, run again in a few minutes)');
}
check('GET leaderboard', (await call('/api/matches/demo/leaderboard')).status === 200);

const abuse = await call('/api/matches/demo/chat', { token: fan.token, body: { text: 'you are a stupid idiot, I hate you' } });
check('abusive chat blocked with 422', abuse.status === 422, `status ${abuse.status}`);
const chatter = await newFan();
const codes = await Promise.all([1, 2, 3, 4, 5, 6].map((i) =>
  call('/api/matches/demo/chat', { token: chatter.token, body: { text: `Great over ${i}` } }).then((r) => r.status)));
check('5 chat messages per 10s', codes.filter((c) => c === 201).length === 5 && codes.includes(429), codes.join(','));

const top = await call('/api/matches/demo/ask', { token: fan.token, body: { question: 'Who is the top scorer?' } });
check('ask answers from data', !!top.json?.answer, top.json?.answer);
const weather = await call('/api/matches/demo/ask', { token: fan.token, body: { question: 'What will the weather be tomorrow?' } });
check('ask refuses unsupported question', /only answer|don't have/i.test(weather.json?.answer ?? ''));

const asFan = await call('/api/matches/demo/simulate', { token: fan.token, body: { action: 'step' } });
check('fan cannot simulate (403)', asFan.status === 403, `status ${asFan.status}`);
const anon = await call('/api/matches/demo/simulate', { body: { action: 'step' } });
check('no token cannot simulate (401)', anon.status === 401, `status ${anon.status}`);

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
