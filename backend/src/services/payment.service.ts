import crypto from 'crypto';
import Razorpay from 'razorpay';
import { PaymentStatus } from '@prisma/client';
import { env } from '../lib/env';
import { prisma } from '../lib/prisma';
import { emitNewPaidOrderToKitchen, KdsOrderPayload } from '../lib/socket';
import { AppError } from '../middleware/errorHandler';
import { getOrderReceiptById, OrderWithDetails } from './order.service';

let razorpayClient: Razorpay | null = null;

function getRazorpayClient(): Razorpay {
  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayClient;
}

export interface InitiatedPaymentDetails {
  paymentMode: 'MOCK' | 'RAZORPAY';
  gatewayOrderId: string;
  razorpayKeyId?: string;
}

export async function initiatePaymentForOrder(
  order: OrderWithDetails
): Promise<InitiatedPaymentDetails> {
  if (env.MOCK_PAYMENT_MODE) {
    const gatewayOrderId = `mock_order_${crypto.randomUUID()}`;
    await prisma.payment.create({
      data: {
        orderId: order.id,
        gatewayOrderId,
        status: PaymentStatus.PENDING,
      },
    });

    return {
      paymentMode: 'MOCK',
      gatewayOrderId,
    };
  }

  const razorpay = getRazorpayClient();
  const rzpOrder = await razorpay.orders.create({
    amount: order.totalAmount,
    currency: 'INR',
    receipt: order.id,
    notes: {
      orderId: order.id,
      tableNumber: String(order.table.tableNumber),
      floor: order.table.floor,
    },
  });

  await prisma.payment.create({
    data: {
      orderId: order.id,
      gatewayOrderId: rzpOrder.id,
      status: PaymentStatus.PENDING,
    },
  });

  return {
    paymentMode: 'RAZORPAY',
    gatewayOrderId: rzpOrder.id,
    razorpayKeyId: env.RAZORPAY_KEY_ID,
  };
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signature: string): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const receivedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  if (!env.RAZORPAY_KEY_SECRET) {
    return false;
  }

  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(payload)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const receivedBuf = Buffer.from(params.razorpaySignature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export interface ConfirmPaidResult {
  alreadyPaid: boolean;
  order: KdsOrderPayload;
}

/**
 * Idempotently transitions an order to PAID and emits `new_order` to `/kitchen`.
 * If `paymentStatus === 'PAID'` already (e.g. duplicate webhook or verify + webhook race),
 * no duplicate Socket.io event is emitted.
 */
export async function markOrderAsPaidAndNotifyKitchen(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
}): Promise<ConfirmPaidResult> {
  const txResult = await prisma.$transaction(
    async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { gatewayOrderId: params.gatewayOrderId },
        select: {
          id: true,
          orderId: true,
          order: {
            select: { paymentStatus: true },
          },
        },
      });

      if (!payment) {
        throw new AppError(
          404,
          `Payment record not found for gateway order ${params.gatewayOrderId}`
        );
      }

      // Rule 3: Explicit webhook idempotency check
      if (payment.order.paymentStatus === PaymentStatus.PAID) {
        return {
          alreadyPaid: true,
          orderId: payment.orderId,
        };
      }

      // Atomic conditional update guards against concurrent webhook delivery
      const updatedCount = await tx.order.updateMany({
        where: {
          id: payment.orderId,
          paymentStatus: { not: PaymentStatus.PAID },
        },
        data: {
          paymentStatus: PaymentStatus.PAID,
        },
      });

      if (updatedCount.count === 0) {
        return {
          alreadyPaid: true,
          orderId: payment.orderId,
        };
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.PAID,
          gatewayPaymentId: params.gatewayPaymentId,
          paidAt: new Date(),
        },
      });

      return {
        alreadyPaid: false,
        orderId: payment.orderId,
      };
    },
    { maxWait: 10000, timeout: 20000 }
  );

  // Read-only hydrated order fetch runs outside the transaction to keep locks short
  const order = await getOrderReceiptById(txResult.orderId);

  // Rule 2: Emit to /kitchen ONLY after DB transaction confirms transition to PAID
  if (!txResult.alreadyPaid) {
    emitNewPaidOrderToKitchen(order);
  }

  return {
    alreadyPaid: txResult.alreadyPaid,
    order,
  };
}

export async function markOrderAsFailed(params: {
  gatewayOrderId: string;
  gatewayPaymentId?: string;
}): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { gatewayOrderId: params.gatewayOrderId },
        select: {
          id: true,
          orderId: true,
          order: { select: { paymentStatus: true } },
        },
      });

      if (!payment || payment.order.paymentStatus === PaymentStatus.PAID) {
        return;
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          ...(params.gatewayPaymentId ? { gatewayPaymentId: params.gatewayPaymentId } : {}),
        },
      });

      await tx.order.updateMany({
        where: {
          id: payment.orderId,
          paymentStatus: PaymentStatus.PENDING,
        },
        data: {
          paymentStatus: PaymentStatus.FAILED,
        },
      });
    },
    { maxWait: 10000, timeout: 20000 }
  );
}
