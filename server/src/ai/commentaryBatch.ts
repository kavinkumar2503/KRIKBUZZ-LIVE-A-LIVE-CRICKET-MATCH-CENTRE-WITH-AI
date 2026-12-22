import { prisma } from '../config/db.js';
import { isGeminiConfigured } from '../config/env.js';
import { logger } from '../utils/logger.js';
import type { CommentaryInput } from './commentary.js';
import { generateWithGemini } from './gemini.js';

export const BATCH_SIZE = 5;
const MAX_WAIT_MS = 20_000;

export interface CommentaryJob {
  ballId: string;
  seq: number;
  matchId: string;
  input: CommentaryInput;
}

type Publish = (payload: {
  seq: number;
  matchId: string;
  commentary: string;
  aiGenerated: boolean;
}) => void;

interface Queue {
  jobs: CommentaryJob[];
  timer: NodeJS.Timeout | null;
}

const queues = new Map<string, Queue>();

/** Reads the model's JSON reply into seq -> line, skipping anything malformed. */
export function parseBatchReply(reply: string): Map<number, string> {
  const lines = new Map<number, string>();
  try {
    const data: unknown = JSON.parse(reply.replace(/```(json)?/g, '').trim());
    if (!Array.isArray(data)) return lines;
    for (const item of data as Array<{ seq?: unknown; line?: unknown } | null>) {
      if (typeof item?.seq !== 'number' || typeof item.line !== 'string') continue;
      const line = item.line.replace(/\s+/g, ' ').trim();
      if (line.length > 0 && line.length <= 220) lines.set(item.seq, line);
    }
  } catch {
    logger.warn('Commentary batch reply was not valid JSON');
  }
  return lines;
}

async function flush(matchId: string, publish: Publish): Promise<void> {
  const queue = queues.get(matchId);
  if (!queue) return;
  queues.delete(matchId);
  if (queue.timer) clearTimeout(queue.timer);

  const prompt = [
    'Write ONE short exciting cricket commentary sentence (max 18 words) for EACH delivery below.',
    'Use ONLY the facts of that delivery. Do NOT invent scores, totals or players. Write player names exactly as given.',
    'Reply with a JSON array of objects: {"seq": number, "line": string}.',
    JSON.stringify(
      queue.jobs.map(({ seq, input }) => ({ seq, ...input, over: input.over + 1 }))
    ),
  ].join('\n');

  const reply = await generateWithGemini(prompt, {
    systemInstruction: 'You are a concise, factual cricket commentator. Return only JSON.',
    temperature: 0.5,
    maxOutputTokens: 1200,
    timeoutMs: 15_000,
    responseMimeType: 'application/json',
  });
  if (!reply) return; // template commentary stays

  const lines = parseBatchReply(reply);
  for (const job of queue.jobs) {
    const commentary = lines.get(job.seq);
    if (!commentary) continue;
    // updateMany does not throw if the ball has since been removed
    const { count } = await prisma.ball.updateMany({
      where: { id: job.ballId },
      data: { commentary, aiGenerated: true },
    });
    if (count > 0) {
      publish({ seq: job.seq, matchId, commentary, aiGenerated: true });
    }
  }
}

/** Queue a ball for AI commentary. Balls bowled with no viewers keep the template. */
export function queueCommentary(job: CommentaryJob, viewers: number, publish: Publish): void {
  if (!isGeminiConfigured || viewers === 0) return;

  const run = () =>
    void flush(job.matchId, publish).catch((err) =>
      logger.warn('Async AI commentary failed', {
        error: err instanceof Error ? err.message : String(err),
      })
    );

  let queue = queues.get(job.matchId);
  if (!queue) {
    queue = { jobs: [], timer: setTimeout(run, MAX_WAIT_MS) };
    queues.set(job.matchId, queue);
  }
  queue.jobs.push(job);
  if (queue.jobs.length >= BATCH_SIZE) run();
}
