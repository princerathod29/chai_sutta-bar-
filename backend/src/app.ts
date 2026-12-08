import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './lib/env';
import { asyncHandler } from './lib/asyncHandler';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import adminRoutes from './routes/admin.routes';
import authRoutes from './routes/auth.routes';
import kitchenRoutes from './routes/kitchen.routes';
import paymentRoutes, { razorpayWebhookHandler } from './routes/payment.routes';
import publicRoutes from './routes/public.routes';

export function createApp(): express.Express {
  const app = express();
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );

  // Raw body middleware MUST be registered before express.json() for Razorpay HMAC verification
  app.post(
    '/api/payments/webhook/razorpay',
    express.raw({ type: 'application/json' }),
    asyncHandler(razorpayWebhookHandler)
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/kitchen', kitchenRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', publicRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
