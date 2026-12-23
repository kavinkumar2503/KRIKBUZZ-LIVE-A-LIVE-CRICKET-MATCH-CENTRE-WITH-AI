import type { Request, Response } from 'express';
import {
  getBallsSince,
  getMatchScoreboard,
  listMatchesWithScoreboards,
} from '../services/matchService.js';

export async function listMatchesController(_req: Request, res: Response): Promise<void> {
  const matches = await listMatchesWithScoreboards();
  res.status(200).json({ matches });
}

export async function getMatchController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const { match, scoreboard } = await getMatchScoreboard(matchId);
  res.status(200).json({
    match: {
      id: match.id,
      name: match.name,
      status: match.status,
      format: match.format,
      oversPerInnings: match.oversPerInnings,
      currentCycle: match.currentCycle,
      currentInnings: match.currentInnings,
      teamA: match.teamA,
      teamB: match.teamB,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      target: match.target,
      result: match.result,
      createdAt: match.createdAt.toISOString(),
    },
    scoreboard,
  });
}

export async function getBallsController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const sinceRaw = req.query.since;
  const limitRaw = req.query.limit;

  const since = typeof sinceRaw === 'string' && sinceRaw.length > 0 ? Number(sinceRaw) : 0;
  const limit = typeof limitRaw === 'string' && limitRaw.length > 0 ? Number(limitRaw) : undefined;

  const balls = await getBallsSince(matchId, since, limit);
  res.status(200).json({ balls });
}

