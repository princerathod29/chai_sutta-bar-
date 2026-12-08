import { Router } from 'express';
import { z } from 'zod';
import { env } from '../lib/env';
import { requireAuth, signStaffToken, timingSafeEquals } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const kitchenLoginSchema = z.object({
  pin: z.string().min(1, 'PIN is required'),
});

const adminLoginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/kitchen/login', (req, res, next) => {
  try {
    const { pin } = kitchenLoginSchema.parse(req.body);
    if (!timingSafeEquals(pin.trim(), env.KITCHEN_PIN)) {
      throw new AppError(401, 'Invalid kitchen PIN');
    }

    const token = signStaffToken({ role: 'kitchen', sub: 'kitchen-display' });
    res.json({ token, role: 'kitchen' });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/login', (req, res, next) => {
  try {
    const { username, password } = adminLoginSchema.parse(req.body);
    const validUser = timingSafeEquals(username.trim(), env.ADMIN_USERNAME);
    const validPass = timingSafeEquals(password, env.ADMIN_PASSWORD);

    if (!validUser || !validPass) {
      throw new AppError(401, 'Invalid admin credentials');
    }

    const token = signStaffToken({ role: 'admin', sub: env.ADMIN_USERNAME });
    res.json({ token, role: 'admin' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth(), (req, res) => {
  res.json({ staff: req.staff });
});

export default router;
