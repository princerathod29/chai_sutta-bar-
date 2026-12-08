import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/asyncHandler';
import { env } from '../lib/env';
import { AppError } from '../middleware/errorHandler';
import {
  markOrderAsFailed,
  markOrderAsPaidAndNotifyKitchen,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../services/payment.service';

const router = Router();

const mockConfirmSchema = z.object({
  gatewayOrderId: z.string().min(1),
  gatewayPaymentId: z.string().optional(),
  simulateResult: z.enum(['SUCCESS', 'FAILED']).default('SUCCESS'),
});

const razorpayVerifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

/**
 * Local Mock UPI payment confirmation / failure endpoint.
 * Simulates the payment gateway webhook when MOCK_PAYMENT_MODE=true.
 */
router.post(
  '/mock/confirm',
  asyncHandler(async (req, res) => {
    if (!env.MOCK_PAYMENT_MODE) {
      throw new AppError(403, 'Mock payment endpoint is disabled when MOCK_PAYMENT_MODE=false');
    }

    const { gatewayOrderId, gatewayPaymentId, simulateResult } = mockConfirmSchema.parse(req.body);

    if (simulateResult === 'FAILED') {
      await markOrderAsFailed({
        gatewayOrderId,
        gatewayPaymentId: gatewayPaymentId ?? `mock_fail_${crypto.randomUUID()}`,
      });
      res.status(402).json({
        status: 'FAILED',
        error: 'Mock UPI payment declined. Order was not sent to the kitchen.',
      });
      return;
    }

    const resolvedPaymentId = gatewayPaymentId ?? `mock_pay_${crypto.randomUUID()}`;
    const result = await markOrderAsPaidAndNotifyKitchen({
      gatewayOrderId,
      gatewayPaymentId: resolvedPaymentId,
    });

    res.json({
      status: 'PAID',
      alreadyPaid: result.alreadyPaid,
      order: result.order,
    });
  })
);

/**
 * Verifies Razorpay Checkout handler callback signature on the server.
 * Shares the same idempotent transition as the webhook so double-processing never emits duplicates.
 */
router.post(
  '/razorpay/verify',
  asyncHandler(async (req, res) => {
    if (env.MOCK_PAYMENT_MODE) {
      throw new AppError(400, 'Razorpay verification disabled in MOCK_PAYMENT_MODE');
    }

    const parsed = razorpayVerifySchema.parse(req.body);
    const isValid = verifyRazorpayCheckoutSignature({
      razorpayOrderId: parsed.razorpay_order_id,
      razorpayPaymentId: parsed.razorpay_payment_id,
      razorpaySignature: parsed.razorpay_signature,
    });

    if (!isValid) {
      throw new AppError(400, 'Invalid Razorpay payment signature');
    }

    const result = await markOrderAsPaidAndNotifyKitchen({
      gatewayOrderId: parsed.razorpay_order_id,
      gatewayPaymentId: parsed.razorpay_payment_id,
    });

    res.json({
      status: 'PAID',
      alreadyPaid: result.alreadyPaid,
      order: result.order,
    });
  })
);

/**
 * Raw-body Razorpay Webhook Handler.
 * Must be mounted with express.raw({ type: 'application/json' }) BEFORE express.json().
 */
export async function razorpayWebhookHandler(req: Request, res: Response): Promise<void> {
  if (env.MOCK_PAYMENT_MODE) {
    res.status(400).json({ error: 'Razorpay webhook is disabled in MOCK_PAYMENT_MODE' });
    return;
  }

  const signatureHeader = req.headers['x-razorpay-signature'];
  const signature = typeof signatureHeader === 'string' ? signatureHeader : '';
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    res.status(400).json({ error: 'Invalid webhook signature' });
    return;
  }

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string } };
      order?: { entity?: { id?: string } };
    };
  };

  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Invalid JSON payload' });
    return;
  }

  const eventName = event.event ?? '';
  const paymentEntity = event.payload?.payment?.entity;
  const orderEntity = event.payload?.order?.entity;
  const gatewayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
  const gatewayPaymentId = paymentEntity?.id;

  if (!gatewayOrderId) {
    res.status(200).json({ received: true, ignored: true });
    return;
  }

  if (eventName === 'payment.captured' || eventName === 'order.paid') {
    const result = await markOrderAsPaidAndNotifyKitchen({
      gatewayOrderId,
      gatewayPaymentId: gatewayPaymentId ?? `rzp_order_${gatewayOrderId}`,
    });
    res.status(200).json({ received: true, alreadyPaid: result.alreadyPaid });
    return;
  }

  if (eventName === 'payment.failed') {
    await markOrderAsFailed({
      gatewayOrderId,
      gatewayPaymentId,
    });
    res.status(200).json({ received: true, status: 'FAILED' });
    return;
  }

  res.status(200).json({ received: true, ignored: true });
}

export default router;
