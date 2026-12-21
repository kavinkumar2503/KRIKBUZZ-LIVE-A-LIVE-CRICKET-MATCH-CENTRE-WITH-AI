import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { getMatchOrThrow } from '../services/matchService.js';
import { startNextMatchCycle } from '../services/scoringService.js';
import { matchSimulator, type ForcedOutcome } from '../simulator/matchSimulator.js';
import { ConflictError } from '../utils/errors.js';
import { getGeminiStatus } from '../ai/gemini.js';

export const simulateSchema = z.object({
  action: z.enum(['step', 'start', 'stop', 'new_cycle']).default('step'),
  outcome: z
    .enum(['dot', 'single', 'double', 'triple', 'four', 'six', 'wicket', 'wide', 'no_ball', 'bye', 'leg_bye'])
    .optional(),
  intervalMs: z.coerce.number().int().min(500).max(60000).optional(),
});

export async function simulateController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  await getMatchOrThrow(matchId);

  const { action, outcome, intervalMs } = req.body as z.infer<typeof simulateSchema>;

  await prisma.adminAuditLog.create({
    data: {
      adminId: req.user!.id,
      matchId,
      action,
      payload: JSON.stringify({ outcome, intervalMs }),
    },
  });

  if (action === 'start') {
    const started = matchSimulator.start(matchId, intervalMs);
    if (!started) {
      throw new ConflictError(`Simulator is already running for match "${matchId}"`);
    }
    res.status(200).json({
      message: `Simulator started for match "${matchId}"`,
      status: matchSimulator.getStatus(matchId),
    });
    return;
  }

  if (action === 'stop') {
    const stopped = matchSimulator.stop(matchId);
    res.status(200).json({
      message: stopped
        ? `Simulator stopped for match "${matchId}"`
        : `Simulator was not running for match "${matchId}"`,
      status: matchSimulator.getStatus(matchId),
    });
    return;
  }

  if (action === 'new_cycle') {
    const match = await startNextMatchCycle(matchId);
    res.status(200).json({
      message: `Started cycle ${match.currentCycle} for match "${matchId}"`,
      cycle: match.currentCycle,
      status: matchSimulator.getStatus(matchId),
    });
    return;
  }

  // action === 'step'
  const result = await matchSimulator.tick(matchId, outcome as ForcedOutcome | undefined);
  res.status(200).json({
    message: result ? 'Delivery simulated' : 'Delivery skipped (tick already in progress)',
    result,
    status: matchSimulator.getStatus(matchId),
  });
}

export async function getAdminStatusController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id ?? 'demo');
  await getMatchOrThrow(matchId);

  const [logs, userCount, ballCount, predictionCount, chatCount] = await Promise.all([
    prisma.adminAuditLog.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: { admin: { select: { name: true, email: true } } },
    }),
    prisma.user.count(),
    prisma.ball.count({ where: { matchId } }),
    prisma.prediction.count({ where: { matchId } }),
    prisma.chatMessage.count({ where: { matchId } }),
  ]);

  res.status(200).json({
    simulator: matchSimulator.getStatus(matchId),
    gemini: getGeminiStatus(),
    totals: {
      users: userCount,
      balls: ballCount,
      predictions: predictionCount,
      chatMessages: chatCount,
    },
    auditLogs: logs.map((l) => ({
      id: l.id,
      action: l.action,
      payload: l.payload,
      adminName: l.admin.name,
      adminEmail: l.admin.email,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}

