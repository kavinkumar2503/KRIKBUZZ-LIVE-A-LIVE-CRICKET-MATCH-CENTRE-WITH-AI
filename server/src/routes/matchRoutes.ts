import { Router } from 'express';
import {
  getBallsController,
  getMatchController,
  listMatchesController,
} from '../controllers/matchController.js';
import {
  createPredictionController,
  getLeaderboardController,
  getMyPredictionsController,
  predictionSchema,
} from '../controllers/predictionController.js';
import {
  chatMessageSchema,
  getChatController,
  postChatController,
} from '../controllers/chatController.js';
import { askMatchController, askMatchSchema } from '../controllers/aiController.js';
import {
  getAdminStatusController,
  simulateController,
  simulateSchema,
} from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { chatUserRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';

export const matchRouter = Router();

// Public live match read routes
matchRouter.get('/', listMatchesController);
matchRouter.get('/:id', getMatchController);
matchRouter.get('/:id/balls', getBallsController);
matchRouter.get('/:id/leaderboard', getLeaderboardController);
matchRouter.get('/:id/chat', getChatController);

// Ask the Match AI (publicly accessible so fans can ask match questions immediately)
matchRouter.post('/:id/ask', validateBody(askMatchSchema), askMatchController);

// Authenticated fan predictions
matchRouter.post(
  '/:id/predictions',
  authenticate,
  validateBody(predictionSchema),
  createPredictionController
);
matchRouter.get('/:id/predictions/me', authenticate, getMyPredictionsController);

// Authenticated fan chat with per-user rate limiting (5 msgs / 10s) and AI moderation
matchRouter.post(
  '/:id/chat',
  authenticate,
  chatUserRateLimiter,
  validateBody(chatMessageSchema),
  postChatController
);

// Admin-only simulation & control routes
matchRouter.post(
  '/:id/simulate',
  authenticate,
  requireRole('admin'),
  validateBody(simulateSchema),
  simulateController
);
matchRouter.get('/:id/admin', authenticate, requireRole('admin'), getAdminStatusController);

