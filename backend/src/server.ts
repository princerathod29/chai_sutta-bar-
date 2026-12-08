import http from 'http';
import { createApp } from './app';
import { env } from './lib/env';
import { prisma } from './lib/prisma';
import { initSocketServer } from './lib/socket';

async function bootstrap(): Promise<void> {
  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    console.log(
      `[API] Server running on http://localhost:${env.PORT} (MOCK_PAYMENT_MODE=${env.MOCK_PAYMENT_MODE})`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[API] Received ${signal}. Shutting down gracefully...`);
    io.close();
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[API] Failed to start server:', err);
  process.exit(1);
});
