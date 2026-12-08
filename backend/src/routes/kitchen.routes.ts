import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/asyncHandler';
import { requireAuth } from '../middleware/auth';
import { getPaidKitchenOrders, markPaidOrderServed } from '../services/order.service';

const router = Router();

router.use(requireAuth('kitchen', 'admin'));

router.get(
  '/orders',
  asyncHandler(async (_req, res) => {
    const orders = await getPaidKitchenOrders();
    res.json(orders);
  })
);

router.patch(
  '/orders/:orderId/serve',
  asyncHandler(async (req, res) => {
    const orderId = z.string().uuid('Invalid orderId').parse(req.params.orderId);
    const order = await markPaidOrderServed(orderId);
    res.json({ order });
  })
);

export default router;
