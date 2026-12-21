import { generateWithGemini } from './gemini.js';
import { isGeminiConfigured, env } from '../config/env.js';
import type { ScoreboardSnapshot, BatterStats, BowlerStats, BallRecord } from '../utils/cricket.js';

export interface AskMatchResult {
  answer: string;
  grounded: boolean;
  source: 'backend_calculation' | 'gemini_grounded' | 'refused';
  model: string | null;
}

const OUT_OF_SCOPE_PATTERNS = [
  /\b(weather|rain|forecast|temperature|humidity)\b/i,
  /\b(stadium\s+capacity|pitch\s+report|toss\s+winner|umpires?|referee)\b/i,
  /\b(career|world\s+cup\s+\d{4}|ipl\s+\d{4}|test\s+ranking|icc\s+ranking|biography|age|salary|net\s+worth|born|wife|girlfriend)\b/i,
  /\b(who\s+will\s+win\s+tomorrow|next\s+match|stock|bitcoin|crypto|president|prime\s+minister|election|recipe|movie|coding|python)\b/i,
  /\b(predict\s+the\s+future|guarantee|betting\s+odds|dream11)\b/i,
];

function getAllBatters(scoreboard: ScoreboardSnapshot): BatterStats[] {
  const list: BatterStats[] = [];
  if (scoreboard.innings1) list.push(...scoreboard.innings1.batters);
  if (scoreboard.innings2) list.push(...scoreboard.innings2.batters);
  return list;
}

function getAllBowlers(scoreboard: ScoreboardSnapshot): BowlerStats[] {
  const list: BowlerStats[] = [];
  if (scoreboard.innings1) list.push(...scoreboard.innings1.bowlers);
  if (scoreboard.innings2) list.push(...scoreboard.innings2.bowlers);
  return list;
}

function summarizeOver(balls: BallRecord[], innings: number, overNumber: number): string {
  const overBalls = balls.filter((b) => b.innings === innings && b.over === overNumber);
  if (overBalls.length === 0) {
    return `No deliveries have been bowled in over ${overNumber + 1} of innings ${innings} yet.`;
  }
  const runs = overBalls.reduce((sum, b) => sum + b.runs, 0);
  const wickets = overBalls.filter((b) => b.wicket).length;
  const details = overBalls
    .map((b) => {
      if (b.wicket) return `W(${b.dismissalType ?? 'out'})`;
      if (b.extraType === 'wide') return `${b.runs}wd`;
      if (b.extraType === 'no_ball') return `${b.runs}nb`;
      if (b.extraType === 'bye') return `${b.runs}b`;
      if (b.extraType === 'leg_bye') return `${b.runs}lb`;
      return `${b.runs}`;
    })
    .join(', ');
  const bowler = overBalls[0].bowler;
  return `Over ${overNumber + 1} (innings ${innings}, bowled by ${bowler}) produced ${runs} run${
    runs === 1 ? '' : 's'
  } and ${wickets} wicket${wickets === 1 ? '' : 's'}. Deliveries: [${details}].`;
}

/**
 * Deterministic backend answerer over verified database facts.
 * Returns null if the question needs broader phrasing/interpretation.
 */
function answerFromBackendFacts(
  question: string,
  scoreboard: ScoreboardSnapshot,
  cycleBalls: BallRecord[]
): AskMatchResult | null {
  const q = question.toLowerCase().trim();

  if (OUT_OF_SCOPE_PATTERNS.some((re) => re.test(q))) {
    return {
      answer:
        "I can only answer questions using live data recorded for this match (score, wickets, overs, run rate, extras, boundaries, batters, bowlers, and ball-by-ball history). I don't have data for that question.",
      grounded: false,
      source: 'refused',
      model: null,
    };
  }

  if (cycleBalls.length === 0) {
    return {
      answer: `No deliveries have been recorded yet in ${scoreboard.battingTeam} vs ${scoreboard.bowlingTeam}. Once the first ball is bowled, I can answer using real match data.`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Top scorer
  if (/(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*run|best\s*bat)/i.test(q)) {
    const batters = getAllBatters(scoreboard).sort((a, b) => b.runs - a.runs || a.balls - b.balls);
    const top = batters[0];
    if (!top) {
      return {
        answer: 'No batting figures are available yet.',
        grounded: true,
        source: 'backend_calculation',
        model: null,
      };
    }
    return {
      answer: `${top.name} is the top scorer with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Top wicket taker / best bowler
  if (/(top\s*wicket|most\s*wickets|best\s*bowl|leading\s*wicket)/i.test(q)) {
    const bowlers = getAllBowlers(scoreboard).sort(
      (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
    );
    const top = bowlers[0];
    if (!top || top.wickets === 0) {
      return {
        answer: 'No bowler has taken a wicket yet in this match cycle.',
        grounded: true,
        source: 'backend_calculation',
        model: null,
      };
    }
    return {
      answer: `${top.name} leads the bowling with ${top.wickets} wicket${
        top.wickets === 1 ? '' : 's'
      } for ${top.runsConceded} runs in ${top.overs} overs (economy ${top.economy}).`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Current run rate
  if (/(run\s*rate|crr|scoring\s*rate)/i.test(q)) {
    let extra = '';
    if (scoreboard.requiredRunRate !== null && scoreboard.target !== null) {
      extra = ` Required run rate to reach ${scoreboard.target} is ${scoreboard.requiredRunRate}.`;
    }
    return {
      answer: `${scoreboard.battingTeam}'s current run rate is ${scoreboard.runRate} (${scoreboard.runs}/${scoreboard.wickets} in ${scoreboard.overs} overs).${extra}`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Sixes
  if (/\bsixes?\b|\b6s\b/i.test(q)) {
    const totalSixes =
      (scoreboard.innings1?.sixes ?? 0) + (scoreboard.innings2?.sixes ?? 0);
    return {
      answer: `${scoreboard.battingTeam} has hit ${scoreboard.sixes} six${
        scoreboard.sixes === 1 ? '' : 'es'
      } in the current innings (${totalSixes} six${totalSixes === 1 ? '' : 'es'} total in the match).`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Fours / boundaries
  if (/\bfours?\b|\b4s\b|\bboundaries\b/i.test(q)) {
    const totalFours =
      (scoreboard.innings1?.fours ?? 0) + (scoreboard.innings2?.fours ?? 0);
    const totalSixes =
      (scoreboard.innings1?.sixes ?? 0) + (scoreboard.innings2?.sixes ?? 0);
    return {
      answer: `In the current innings, ${scoreboard.battingTeam} has hit ${scoreboard.fours} four${
        scoreboard.fours === 1 ? '' : 's'
      } and ${scoreboard.sixes} six${scoreboard.sixes === 1 ? '' : 'es'}. Across the match so far: ${totalFours} fours and ${totalSixes} sixes.`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Wickets fallen
  if (/(how\s+many\s+wickets|wickets?\s+(have\s+)?fallen|wickets?\s+lost|total\s+wickets)/i.test(q)) {
    return {
      answer: `${scoreboard.battingTeam} has lost ${scoreboard.wickets} wicket${
        scoreboard.wickets === 1 ? '' : 's'
      } in innings ${scoreboard.currentInnings} (${scoreboard.runs}/${scoreboard.wickets} in ${scoreboard.overs} overs).`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Extras
  if (/\bextras?\b|\bwides?\b|\bno[- ]?balls?\b|\bbyes?\b/i.test(q)) {
    const active = scoreboard.currentInnings === 2 ? scoreboard.innings2 : scoreboard.innings1;
    const ex = active?.extras ?? { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };
    return {
      answer: `Extras in innings ${scoreboard.currentInnings}: ${ex.total} total (${ex.wides} wides, ${ex.noBalls} no-balls, ${ex.byes} byes, ${ex.legByes} leg-byes).`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Last over / previous over
  if (/(last\s+over|previous\s+over|recent\s+over|what\s+happened\s+in\s+the\s+last\s+over)/i.test(q)) {
    const activeBalls = cycleBalls.filter((b) => b.innings === scoreboard.currentInnings);
    const overNumbers = Array.from(new Set(activeBalls.map((b) => b.over))).sort((a, b) => a - b);
    const completedOvers = overNumbers.filter(
      (ov) => activeBalls.filter((b) => b.over === ov && b.isLegal).length >= 6
    );
    const targetOver =
      completedOvers.length > 0
        ? completedOvers[completedOvers.length - 1]
        : overNumbers[overNumbers.length - 1];
    return {
      answer: summarizeOver(cycleBalls, scoreboard.currentInnings, targetOver),
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Specific over number (e.g., "over 3")
  const overMatch = q.match(/\bover\s+(\d+)\b/i);
  if (overMatch) {
    const displayOver = Number(overMatch[1]);
    if (displayOver >= 1 && displayOver <= scoreboard.oversPerInnings) {
      return {
        answer: summarizeOver(cycleBalls, scoreboard.currentInnings, displayOver - 1),
        grounded: true,
        source: 'backend_calculation',
        model: null,
      };
    }
  }

  // Score / runs / target
  if (/(how\s+many\s+runs|current\s+score|what('?s|\s+is)\s+the\s+score|score\s+right\s+now|target)/i.test(q)) {
    let extra = '';
    if (scoreboard.target !== null && scoreboard.requiredRuns !== null) {
      extra = ` Target: ${scoreboard.target} (need ${scoreboard.requiredRuns} more runs).`;
    }
    return {
      answer: `${scoreboard.battingTeam} is ${scoreboard.runs}/${scoreboard.wickets} after ${scoreboard.overs} overs (innings ${scoreboard.currentInnings}, run rate ${scoreboard.runRate}).${extra}`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  // Current batters / crease / bowler
  if (/(who\s+is\s+batting|current\s+bat|on\s+strike|at\s+the\s+crease)/i.test(q)) {
    const batters = scoreboard.currentBatters;
    if (batters.length === 0) {
      return {
        answer: 'No current batters are recorded yet.',
        grounded: true,
        source: 'backend_calculation',
        model: null,
      };
    }
    const text = batters.map((b) => `${b.name} (${b.runs} off ${b.balls})`).join(' and ');
    return {
      answer: `Currently batting: ${text}.`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  if (/(who\s+is\s+bowling|current\s+bowl)/i.test(q)) {
    const bw = scoreboard.currentBowler;
    if (!bw) {
      return {
        answer: 'No current bowler is recorded yet.',
        grounded: true,
        source: 'backend_calculation',
        model: null,
      };
    }
    return {
      answer: `Current bowler: ${bw.name} (${bw.overs} overs, ${bw.wickets}/${bw.runsConceded}, economy ${bw.economy}).`,
      grounded: true,
      source: 'backend_calculation',
      model: null,
    };
  }

  return null;
}

/**
 * Ask the Match: strictly grounded in actual PostgreSQL match data.
 * Exact numerical questions are calculated by backend logic.
 * Open-ended match questions use Gemini with verified database context only.
 * Unanswerable questions are refused without fabrication.
 */
export async function askTheMatch(
  question: string,
  scoreboard: ScoreboardSnapshot,
  cycleBalls: BallRecord[]
): Promise<AskMatchResult> {
  // 1. Always try exact deterministic backend calculation & refusal check first
  const exact = answerFromBackendFacts(question, scoreboard, cycleBalls);
  if (exact) {
    return exact;
  }

  // 2. Build compact verified match context from PostgreSQL data
  const context = {
    matchId: scoreboard.matchId,
    status: scoreboard.status,
    currentInnings: scoreboard.currentInnings,
    battingTeam: scoreboard.battingTeam,
    bowlingTeam: scoreboard.bowlingTeam,
    score: `${scoreboard.runs}/${scoreboard.wickets}`,
    overs: scoreboard.overs,
    runRate: scoreboard.runRate,
    target: scoreboard.target,
    requiredRuns: scoreboard.requiredRuns,
    requiredRunRate: scoreboard.requiredRunRate,
    fours: scoreboard.fours,
    sixes: scoreboard.sixes,
    extras: scoreboard.extras,
    result: scoreboard.result,
    currentBatters: scoreboard.currentBatters,
    currentBowler: scoreboard.currentBowler,
    innings1Summary: scoreboard.innings1
      ? {
          battingTeam: scoreboard.innings1.battingTeam,
          score: `${scoreboard.innings1.runs}/${scoreboard.innings1.wickets}`,
          overs: scoreboard.innings1.overs,
          runRate: scoreboard.innings1.runRate,
          batters: scoreboard.innings1.batters,
          bowlers: scoreboard.innings1.bowlers,
        }
      : null,
    innings2Summary: scoreboard.innings2
      ? {
          battingTeam: scoreboard.innings2.battingTeam,
          score: `${scoreboard.innings2.runs}/${scoreboard.innings2.wickets}`,
          overs: scoreboard.innings2.overs,
          runRate: scoreboard.innings2.runRate,
          batters: scoreboard.innings2.batters,
          bowlers: scoreboard.innings2.bowlers,
        }
      : null,
    recentDeliveries: cycleBalls.slice(-8).map((b) => ({
      innings: b.innings,
      over: b.over + 1,
      ball: b.ball,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType,
      wicket: b.wicket,
      batsman: b.batsman,
      bowler: b.bowler,
    })),
  };

  if (isGeminiConfigured) {
    const prompt = [
      'Answer the fan question about this live cricket match using ONLY the verified JSON match data below.',
      'Rules:',
      '- Never invent player names, scores, wickets, overs, or outside facts.',
      '- If the question cannot be answered strictly from the JSON data, politely refuse and state what data is missing.',
      '- Keep the answer concise (1-3 sentences).',
      `VERIFIED_DATA: ${JSON.stringify(context)}`,
      `QUESTION: ${question}`,
    ].join('\n');

    const aiAnswer = await generateWithGemini(prompt, {
      systemInstruction:
        'You are Krikbuzz Live AI match analyst. You strictly refuse to answer anything not supported by the supplied JSON.',
      temperature: 0.2,
      maxOutputTokens: 160,
      timeoutMs: 6000,
    });

    if (aiAnswer) {
      return {
        answer: aiAnswer,
        grounded: true,
        source: 'gemini_grounded',
        model: env.GEMINI_MODEL,
      };
    }
  }

  // 3. Honest fallback when question is not matched by backend formulas & Gemini unavailable
  return {
    answer:
      "I can only answer questions supported by this match's recorded statistics — try asking who the top scorer is, the current score, wickets fallen, run rate, sixes, extras, current batters/bowler, or what happened in the last over.",
    grounded: false,
    source: 'refused',
    model: null,
  };
}

