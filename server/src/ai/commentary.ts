import { generateWithGemini } from './gemini.js';

export interface CommentaryInput {
  innings: number;
  over: number;
  ball: number;
  runs: number;
  extras: number;
  extraType: string | null;
  wicket: boolean;
  dismissalType: string | null;
  batsman: string;
  bowler: string;
}

const DOT_LINES = [
  (d: CommentaryInput) => `Tight line from ${d.bowler}; ${d.batsman} defends solidly for no run.`,
  (d: CommentaryInput) => `Good length outside off, ${d.batsman} leaves it alone. Dot ball.`,
  (d: CommentaryInput) => `Driven straight to mid-off by ${d.batsman}, no run taken.`,
  (d: CommentaryInput) => `Beat the outside edge! Smart bowling from ${d.bowler}.`,
];

const SINGLE_LINES = [
  (d: CommentaryInput) => `A quick single taken by ${d.batsman} to rotate the strike.`,
  (d: CommentaryInput) => `Tapped into the leg side off ${d.bowler}, easy single.`,
  (d: CommentaryInput) => `Worked past square leg by ${d.batsman} for one run.`,
];

const DOUBLE_LINES = [
  (d: CommentaryInput) => `Well-placed into the gap by ${d.batsman}, they rush back for two.`,
  (d: CommentaryInput) => `Driven through the covers off ${d.bowler}, comfortable two runs.`,
];

const FOUR_LINES = [
  (d: CommentaryInput) => `A beautiful cover drive by ${d.batsman} races away for FOUR!`,
  (d: CommentaryInput) => `Cracked through extra cover off ${d.bowler}! That is FOUR.`,
  (d: CommentaryInput) => `Pulled fiercely to the deep square boundary — FOUR runs!`,
];

const SIX_LINES = [
  (d: CommentaryInput) => `Launched over long-on by ${d.batsman}! A towering SIX!`,
  (d: CommentaryInput) => `Pure timing by ${d.batsman} off ${d.bowler} — sails into the stands for SIX!`,
  (d: CommentaryInput) => `Massive strike down the ground! SIX runs for ${d.batsman}!`,
];

const WICKET_LINES = [
  (d: CommentaryInput) =>
    `WICKET! ${d.bowler} strikes — ${d.batsman} departs (${d.dismissalType ?? 'out'})!`,
  (d: CommentaryInput) =>
    `Huge breakthrough! ${d.batsman} is ${d.dismissalType ?? 'out'} off ${d.bowler}.`,
];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

/**
 * Deterministic, fact-accurate fallback commentary when Gemini is unavailable.
 */
export function buildFallbackCommentary(d: CommentaryInput): string {
  const seed = d.over * 7 + d.ball * 3 + d.runs + d.innings;

  if (d.wicket) {
    const base = pick(WICKET_LINES, seed)(d);
    return d.runs > 0 ? `${base} (${d.runs} run${d.runs === 1 ? '' : 's'} added).` : base;
  }

  if (d.extraType === 'wide') {
    return d.runs > 1
      ? `Wide ball from ${d.bowler} down leg — ${d.runs} extras added.`
      : `Wide called! ${d.bowler} drifts outside the guideline for 1 extra.`;
  }

  if (d.extraType === 'no_ball') {
    const batRuns = Math.max(0, d.runs - d.extras);
    return batRuns > 0
      ? `No-ball by ${d.bowler}! ${d.batsman} takes advantage for ${batRuns} off the bat (${d.runs} total).`
      : `No-ball! ${d.bowler} oversteps the crease, 1 extra run awarded.`;
  }

  if (d.extraType === 'bye') {
    return `Beats the keeper! ${d.batsman} steals ${d.runs} bye${d.runs === 1 ? '' : 's'}.`;
  }

  if (d.extraType === 'leg_bye') {
    return `Off the pads of ${d.batsman} — ${d.runs} leg-bye${d.runs === 1 ? '' : 's'} taken.`;
  }

  if (d.runs === 0) return pick(DOT_LINES, seed)(d);
  if (d.runs === 1) return pick(SINGLE_LINES, seed)(d);
  if (d.runs === 2) return pick(DOUBLE_LINES, seed)(d);
  if (d.runs === 3) return `Great running! ${d.batsman} sprints back for three runs off ${d.bowler}.`;
  if (d.runs === 4) return pick(FOUR_LINES, seed)(d);
  if (d.runs >= 6) return pick(SIX_LINES, seed)(d);
  return `${d.batsman} scores ${d.runs} runs off ${d.bowler}.`;
}

/**
 * Generate one concise, factual commentary line using Gemini (if configured),
 * falling back cleanly without ever fabricating delivery statistics.
 */
export async function generateBallCommentary(
  input: CommentaryInput
): Promise<{ commentary: string; aiGenerated: boolean }> {
  const prompt = [
    'Write ONE short exciting cricket commentary sentence (max 18 words).',
    'Use ONLY these exact delivery facts. Do NOT invent any scores, overs, totals, or players:',
    JSON.stringify({
      innings: input.innings,
      over: input.over + 1,
      ball: input.ball,
      runs: input.runs,
      extras: input.extras,
      extraType: input.extraType,
      wicket: input.wicket,
      dismissalType: input.dismissalType,
      batsman: input.batsman,
      bowler: input.bowler,
    }),
  ].join('\n');

  const generated = await generateWithGemini(prompt, {
    systemInstruction:
      'You are a concise, factual cricket commentator. Return only a single commentary line without quotes.',
    temperature: 0.5,
    maxOutputTokens: 300,
    timeoutMs: 10000,
  });

  if (generated) {
    const cleaned = generated.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ').trim();
    if (cleaned.length > 0 && cleaned.length <= 220) {
      return { commentary: cleaned, aiGenerated: true };
    }
  }

  return { commentary: buildFallbackCommentary(input), aiGenerated: false };
}

