import type { Prisma } from '@prisma/client';
import { prisma } from '../config/db.js';
import { BadRequestError, ConflictError } from '../utils/errors.js';
import { scorePrediction, type PredictionBucket } from '../utils/cricket.js';
import { getMatchOrThrow } from './matchService.js';

export interface SubmitPredictionInput {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
}

export async function submitPrediction(input: SubmitPredictionInput) {
  const match = await getMatchOrThrow(input.matchId);

  if (match.status === 'completed') {
    throw new ConflictError('Match is currently completed. Wait for the next match cycle.');
  }

  if (input.over < 0 || input.over >= match.oversPerInnings) {
    throw new BadRequestError(
      `Over must be between 0 and ${match.oversPerInnings - 1} for this match`
    );
  }

  if (input.innings < match.currentInnings) {
    throw new ConflictError('Cannot predict for a previous innings that has already finished.');
  }

  // Lock predictions as soon as the first delivery of that over has been bowled.
  const firstBallOfOver = await prisma.ball.findFirst({
    where: {
      matchId: input.matchId,
      cycle: match.currentCycle,
      innings: input.innings,
      over: input.over,
    },
    select: { id: true, seq: true },
  });

  if (firstBallOfOver) {
    throw new ConflictError(
      `Predictions for innings ${input.innings}, over ${input.over + 1} are locked because the over has already started.`
    );
  }

  // Enforce one prediction per user per cycle/innings/over.
  const existing = await prisma.prediction.findUnique({
    where: {
      userId_matchId_cycle_innings_over: {
        userId: input.userId,
        matchId: input.matchId,
        cycle: match.currentCycle,
        innings: input.innings,
        over: input.over,
      },
    },
  });

  if (existing) {
    throw new ConflictError(
      `You have already submitted a prediction for innings ${input.innings}, over ${input.over + 1}.`
    );
  }

  const prediction = await prisma.prediction.create({
    data: {
      userId: input.userId,
      matchId: input.matchId,
      cycle: match.currentCycle,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
    },
  });

  return {
    id: prediction.id,
    matchId: prediction.matchId,
    cycle: prediction.cycle,
    innings: prediction.innings,
    over: prediction.over,
    bucket: prediction.bucket,
    points: prediction.points,
    actualRuns: prediction.actualRuns,
    scoredAt: prediction.scoredAt?.toISOString() ?? null,
    createdAt: prediction.createdAt.toISOString(),
  };
}

/**
 * Score all unscored predictions for a completed over inside a DB transaction.
 * Returns the number of predictions scored.
 */
export async function scoreOverPredictions(
  tx: Prisma.TransactionClient,
  matchId: string,
  cycle: number,
  innings: number,
  over: number
): Promise<number> {
  const unscored = await tx.prediction.findMany({
    where: {
      matchId,
      cycle,
      innings,
      over,
      points: null,
    },
  });

  if (unscored.length === 0) return 0;

  const overBalls = await tx.ball.findMany({
    where: { matchId, cycle, innings, over },
    select: { runs: true },
  });

  const actualRuns = overBalls.reduce((sum, b) => sum + b.runs, 0);
  const now = new Date();

  await Promise.all(
    unscored.map((pred) => {
      const points = scorePrediction(pred.bucket, actualRuns);
      return tx.prediction.update({
        where: { id: pred.id },
        data: { points, actualRuns, scoredAt: now },
      });
    })
  );

  return unscored.length;
}

export async function getUserPredictions(matchId: string, userId: string) {
  const match = await getMatchOrThrow(matchId);
  const predictions = await prisma.prediction.findMany({
    where: { matchId, userId, cycle: match.currentCycle },
    orderBy: [{ innings: 'desc' }, { over: 'desc' }],
  });

  return predictions.map((p) => ({
    id: p.id,
    matchId: p.matchId,
    cycle: p.cycle,
    innings: p.innings,
    over: p.over,
    displayOver: p.over + 1,
    bucket: p.bucket,
    points: p.points,
    actualRuns: p.actualRuns,
    scoredAt: p.scoredAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  }));
}

export async function getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  await getMatchOrThrow(matchId);

  const predictions = await prisma.prediction.findMany({
    where: { matchId },
    include: {
      user: {
        select: { id: true, name: true },
      },
    },
  });

  const map = new Map<
    string,
    {
      userId: string;
      name: string;
      totalPoints: number;
      correctPredictions: number;
      totalPredictions: number;
    }
  >();

  for (const pred of predictions) {
    const existing = map.get(pred.userId) ?? {
      userId: pred.userId,
      name: pred.user.name,
      totalPoints: 0,
      correctPredictions: 0,
      totalPredictions: 0,
    };

    existing.totalPredictions += 1;
    if (pred.points !== null) {
      existing.totalPoints += pred.points;
      if (pred.points === 10) {
        existing.correctPredictions += 1;
      }
    }

    map.set(pred.userId, existing);
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      b.correctPredictions - a.correctPredictions ||
      a.name.localeCompare(b.name)
  );

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}

