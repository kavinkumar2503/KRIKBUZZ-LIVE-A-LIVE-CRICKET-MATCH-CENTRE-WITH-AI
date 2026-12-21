import { Router } from 'express';
import {
  loginController,
  loginSchema,
  meController,
  signupController,
  signupSchema,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter = Router();

authRouter.post('/signup', authRateLimiter, validateBody(signupSchema), signupController);
authRouter.post('/login', authRateLimiter, validateBody(loginSchema), loginController);
authRouter.get('/me', authenticate, meController);

