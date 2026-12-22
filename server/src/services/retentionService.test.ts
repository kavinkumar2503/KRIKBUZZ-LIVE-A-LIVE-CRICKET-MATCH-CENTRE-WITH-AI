import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KEEP_CYCLES, pruneOldBalls } from './retentionService.js';

const mocks = vi.hoisted(() => ({ deleteMany: vi.fn() }));
vi.mock('../config/db.js', () => ({ prisma: { ball: { deleteMany: mocks.deleteMany } } }));
vi.mock('../utils/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));

describe('pruneOldBalls', () => {
  beforeEach(() => {
    mocks.deleteMany.mockReset();
  });

  it('deletes only cycles older than the retention window', async () => {
    mocks.deleteMany.mockResolvedValue({ count: 3 });
    await pruneOldBalls('demo', KEEP_CYCLES + 5);
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { matchId: 'demo', cycle: { lte: 5 } },
    });
  });

  it('does not throw when the database fails', async () => {
    mocks.deleteMany.mockRejectedValue(new Error('down'));
    await expect(pruneOldBalls('demo', 50)).resolves.toBeUndefined();
  });
});
