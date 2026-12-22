import { prisma } from '../config/db.js';
import { logger } from '../utils/logger.js';

/** Number of most recent match cycles whose deliveries are kept (includes the current one). */
export const KEEP_CYCLES = 20;

/**
 * Delete deliveries from old demo matches so the database stays within its size limit.
 * Predictions, chat and the leaderboard are not touched. Never throws, so a failed
 * cleanup cannot stop the simulator.
 */
export async function pruneOldBalls(matchId: string, currentCycle: number): Promise<void> {
  try {
    const { count } = await prisma.ball.deleteMany({
      where: { matchId, cycle: { lte: currentCycle - KEEP_CYCLES } },
    });
    if (count > 0) logger.info('Pruned old deliveries', { matchId, count });
  } catch (err) {
    logger.warn('Failed to prune old deliveries', {
      matchId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
