import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/asyncHandler';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(requireAuth('admin'));

const menuItemCreateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  category: z.string().trim().min(1, 'Category is required').max(60),
  description: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  price: z.number().int().positive('Price must be positive (in paise)'),
  imageUrl: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  isAvailable: z.boolean().default(true),
});

const menuItemUpdateSchema = menuItemCreateSchema.partial();

const availabilitySchema = z.object({
  isAvailable: z.boolean(),
});

const singleTableCreateSchema = z.object({
  tableNumber: z.number().int().positive(),
  floor: z.string().trim().min(1).max(60).default('1st Floor'),
  isActive: z.boolean().default(true),
});

const bulkTableCreateSchema = z
  .object({
    fromTable: z.number().int().positive(),
    toTable: z.number().int().positive(),
    floor: z.string().trim().min(1).max(60).default('1st Floor'),
  })
  .refine((data) => data.toTable >= data.fromTable, {
    message: 'toTable must be greater than or equal to fromTable',
  })
  .refine((data) => data.toTable - data.fromTable <= 100, {
    message: 'Cannot create more than 100 tables in one batch',
  });

const tableUpdateSchema = z.object({
  floor: z.string().trim().min(1).max(60).optional(),
  isActive: z.boolean().optional(),
});

// ============================================================================
// Menu Management
// ============================================================================

router.get(
  '/menu',
  asyncHandler(async (_req, res) => {
    const items = await prisma.menuItem.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    res.json({ items });
  })
);

router.post(
  '/menu',
  asyncHandler(async (req, res) => {
    const data = menuItemCreateSchema.parse(req.body);
    const item = await prisma.menuItem.create({ data });
    res.status(201).json({ item });
  })
);

router.put(
  '/menu/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid('Invalid menu item ID').parse(req.params.id);
    const data = menuItemUpdateSchema.parse(req.body);

    const item = await prisma.menuItem.update({
      where: { id },
      data,
    });
    res.json({ item });
  })
);

router.patch(
  '/menu/:id/availability',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid('Invalid menu item ID').parse(req.params.id);
    const { isAvailable } = availabilitySchema.parse(req.body);

    const item = await prisma.menuItem.update({
      where: { id },
      data: { isAvailable },
    });
    res.json({ item });
  })
);

router.delete(
  '/menu/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid('Invalid menu item ID').parse(req.params.id);
    const referencedCount = await prisma.orderItem.count({
      where: { menuItemId: id },
    });

    if (referencedCount > 0) {
      throw new AppError(
        409,
        'This item has past orders and cannot be deleted. Mark it Out of Stock instead.',
        'ITEM_HAS_ORDERS'
      );
    }

    await prisma.menuItem.delete({ where: { id } });
    res.status(204).send();
  })
);

// ============================================================================
// Table & QR Management
// ============================================================================

router.get(
  '/tables',
  asyncHandler(async (_req, res) => {
    const tables = await prisma.table.findMany({
      orderBy: { tableNumber: 'asc' },
    });
    res.json({ tables });
  })
);

router.post(
  '/tables',
  asyncHandler(async (req, res) => {
    if ('fromTable' in req.body && 'toTable' in req.body) {
      const { fromTable, toTable, floor } = bulkTableCreateSchema.parse(req.body);
      const created = [];
      for (let num = fromTable; num <= toTable; num++) {
        const table = await prisma.table.upsert({
          where: { tableNumber: num },
          update: { floor, isActive: true },
          create: { tableNumber: num, floor, isActive: true },
        });
        created.push(table);
      }
      res.status(201).json({ tables: created });
      return;
    }

    const data = singleTableCreateSchema.parse(req.body);
    const table = await prisma.table.create({ data });
    res.status(201).json({ table });
  })
);

router.patch(
  '/tables/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid('Invalid table ID').parse(req.params.id);
    const data = tableUpdateSchema.parse(req.body);

    const table = await prisma.table.update({
      where: { id },
      data,
    });
    res.json({ table });
  })
);

router.delete(
  '/tables/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid('Invalid table ID').parse(req.params.id);
    const orderCount = await prisma.order.count({ where: { tableId: id } });

    if (orderCount > 0) {
      throw new AppError(
        409,
        'This table has past orders and cannot be deleted. Disable it instead.',
        'TABLE_HAS_ORDERS'
      );
    }

    await prisma.table.delete({ where: { id } });
    res.status(204).send();
  })
);

export default router;
