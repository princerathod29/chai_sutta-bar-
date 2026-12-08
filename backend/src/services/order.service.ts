import { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { KdsOrderPayload } from '../lib/socket';
import { AppError } from '../middleware/errorHandler';

export interface CheckoutItemInput {
  menuItemId: string;
  quantity: number;
}

const orderWithDetailsInclude = {
  table: {
    select: {
      tableNumber: true,
      floor: true,
    },
  },
  items: {
    include: {
      menuItem: {
        select: {
          name: true,
        },
      },
    },
  },
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{
  include: typeof orderWithDetailsInclude;
}>;

export function formatOrderPayload(order: OrderWithDetails): KdsOrderPayload {
  return {
    id: order.id,
    tableNumber: order.table.tableNumber,
    floor: order.table.floor,
    totalAmount: order.totalAmount,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.menuItem.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  };
}

/**
 * Creates a PENDING order using strictly server-side MenuItem prices from PostgreSQL.
 * Never accepts or trusts client-supplied item prices or totals.
 */
export async function createPendingOrder(
  tableNumber: number,
  rawItems: CheckoutItemInput[]
): Promise<OrderWithDetails> {
  if (!rawItems.length) {
    throw new AppError(400, 'Cart cannot be empty');
  }

  // Merge duplicate menuItemIds into a single quantity sum
  const quantityMap = new Map<string, number>();
  for (const item of rawItems) {
    quantityMap.set(item.menuItemId, (quantityMap.get(item.menuItemId) ?? 0) + item.quantity);
  }

  const menuItemIds = Array.from(quantityMap.keys());

  const [table, menuItems] = await Promise.all([
    prisma.table.findUnique({ where: { tableNumber } }),
    prisma.menuItem.findMany({
      where: { id: { in: menuItemIds } },
    }),
  ]);

  if (!table || !table.isActive) {
    throw new AppError(404, `Table ${tableNumber} is not active or does not exist.`);
  }

  if (menuItems.length !== menuItemIds.length) {
    throw new AppError(400, 'One or more menu items no longer exist.');
  }

  const menuMap = new Map(menuItems.map((m) => [m.id, m]));
  const unavailableNames: string[] = [];
  let serverTotalAmount = 0;

  const orderItemsCreate: Array<{
    menuItemId: string;
    quantity: number;
    unitPrice: number;
  }> = [];

  for (const [menuItemId, quantity] of quantityMap.entries()) {
    const dbItem = menuMap.get(menuItemId);
    if (!dbItem) {
      throw new AppError(400, 'Menu item not found');
    }
    if (!dbItem.isAvailable) {
      unavailableNames.push(dbItem.name);
      continue;
    }

    const lineTotal = dbItem.price * quantity;
    serverTotalAmount += lineTotal;
    orderItemsCreate.push({
      menuItemId: dbItem.id,
      quantity,
      unitPrice: dbItem.price,
    });
  }

  if (unavailableNames.length > 0) {
    throw new AppError(
      409,
      `Currently unavailable: ${unavailableNames.join(', ')}. Please update your cart.`,
      'ITEMS_UNAVAILABLE'
    );
  }

  if (serverTotalAmount <= 0) {
    throw new AppError(400, 'Calculated order total must be positive');
  }

  return prisma.order.create({
    data: {
      tableId: table.id,
      totalAmount: serverTotalAmount,
      paymentStatus: PaymentStatus.PENDING,
      orderStatus: OrderStatus.RECEIVED,
      items: {
        create: orderItemsCreate,
      },
    },
    include: orderWithDetailsInclude,
  });
}

export async function getOrderReceiptById(orderId: string): Promise<KdsOrderPayload> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderWithDetailsInclude,
  });

  if (!order) {
    throw new AppError(404, 'Order not found');
  }

  return formatOrderPayload(order);
}

/**
 * Fetches ONLY PAID orders for the Kitchen Display System.
 * Pending/unpaid/failed orders are strictly excluded.
 */
export async function getPaidKitchenOrders(): Promise<{
  pending: KdsOrderPayload[];
  completed: KdsOrderPayload[];
}> {
  const [pendingOrders, completedOrders] = await Promise.all([
    prisma.order.findMany({
      where: {
        paymentStatus: PaymentStatus.PAID,
        orderStatus: OrderStatus.RECEIVED,
      },
      include: orderWithDetailsInclude,
      orderBy: { createdAt: 'asc' },
    }),
    prisma.order.findMany({
      where: {
        paymentStatus: PaymentStatus.PAID,
        orderStatus: OrderStatus.SERVED,
      },
      include: orderWithDetailsInclude,
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
  ]);

  return {
    pending: pendingOrders.map(formatOrderPayload),
    completed: completedOrders.map(formatOrderPayload),
  };
}

export async function markPaidOrderServed(orderId: string): Promise<KdsOrderPayload> {
  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderWithDetailsInclude,
  });

  if (!existing) {
    throw new AppError(404, 'Order not found');
  }

  if (existing.paymentStatus !== PaymentStatus.PAID) {
    throw new AppError(400, 'Cannot mark an unpaid order as served');
  }

  if (existing.orderStatus === OrderStatus.SERVED) {
    return formatOrderPayload(existing);
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { orderStatus: OrderStatus.SERVED },
    include: orderWithDetailsInclude,
  });

  return formatOrderPayload(updated);
}
