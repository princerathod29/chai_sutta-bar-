import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/asyncHandler';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import {
  createPendingOrder,
  formatOrderPayload,
  getOrderReceiptById,
} from '../services/order.service';
import { initiatePaymentForOrder } from '../services/payment.service';

const router = Router();

const checkoutSchema = z.object({
  tableNumber: z.coerce.number().int().positive(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid('Invalid menuItemId'),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1, 'At least one item is required'),
});

router.get(
  '/health',
  asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  })
);

router.get(
  '/tables/:tableNumber',
  asyncHandler(async (req, res) => {
    const tableNumber = Number(req.params.tableNumber);
    if (!Number.isInteger(tableNumber) || tableNumber <= 0) {
      throw new AppError(400, 'Invalid table number');
    }

    const table = await prisma.table.findUnique({
      where: { tableNumber },
      select: {
        id: true,
        tableNumber: true,
        floor: true,
        isActive: true,
      },
    });

    if (!table || !table.isActive) {
      throw new AppError(404, `Table ${tableNumber} is not active or not found.`);
    }

    res.json({ table });
  })
);

router.get(
  '/menu',
  asyncHandler(async (req, res) => {
    const category =
      typeof req.query.category === 'string' && req.query.category.trim().length > 0
        ? req.query.category.trim()
        : undefined;
    const availableOnly = req.query.availableOnly === 'true';

    const items = await prisma.menuItem.findMany({
      where: {
        ...(category ? { category } : {}),
        ...(availableOnly ? { isAvailable: true } : {}),
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    res.json({ items });
  })
);

router.post(
  '/orders/checkout',
  asyncHandler(async (req, res) => {
    const { tableNumber, items } = checkoutSchema.parse(req.body);

    const order = await createPendingOrder(tableNumber, items);
    const payment = await initiatePaymentForOrder(order);

    res.status(201).json({
      order: formatOrderPayload(order),
      payment,
    });
  })
);

router.get(
  '/orders/:orderId/receipt',
  asyncHandler(async (req, res) => {
    const orderId = z.string().uuid('Invalid orderId').parse(req.params.orderId);
    const order = await getOrderReceiptById(orderId);
    res.json({ order });
  })
);

export default router;
