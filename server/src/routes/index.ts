import { Router } from 'express';
import { authRouter } from './authRoutes.js';
import { matchRouter } from './matchRoutes.js';
import { getGeminiStatus } from '../ai/gemini.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

apiRouter.get('/status', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    gemini: getGeminiStatus(),
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/matches', matchRouter);
