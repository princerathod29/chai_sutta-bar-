import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './env';
import { verifyStaffToken } from '../middleware/auth';

export interface KdsOrderItemPayload {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface KdsOrderPayload {
  id: string;
  tableNumber: number;
  floor: string;
  totalAmount: number;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED';
  orderStatus: 'RECEIVED' | 'SERVED';
  createdAt: string;
  items: KdsOrderItemPayload[];
}

const KITCHEN_ROOM = 'kitchen';

let ioInstance: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 15000,
    pingTimeout: 10000,
  });

  // Only authenticated kitchen or admin clients may subscribe to the kitchen feed
  io.use((socket, next) => {
    const authToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : typeof socket.handshake.query?.token === 'string'
          ? socket.handshake.query.token
          : undefined;

    if (!authToken) {
      next(new Error('Unauthorized: missing kitchen authentication token'));
      return;
    }

    try {
      const payload = verifyStaffToken(authToken);
      if (payload.role !== 'kitchen' && payload.role !== 'admin') {
        next(new Error('Forbidden: invalid role for kitchen display'));
        return;
      }
      socket.data.staff = payload;
      next();
    } catch {
      next(new Error('Unauthorized: invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(KITCHEN_ROOM);

    if (env.NODE_ENV === 'development') {
      console.log(`[Socket.io] Kitchen client connected: ${socket.id}`);
    }

    socket.on('disconnect', (reason) => {
      if (env.NODE_ENV === 'development') {
        console.log(`[Socket.io] Kitchen client disconnected (${socket.id}): ${reason}`);
      }
    });
  });

  ioInstance = io;
  return io;
}

/**
 * Emits a newly PAID order to the ground-floor kitchen display screen.
 * Must ONLY be called after payment has been verified and committed as PAID.
 */
export function emitNewPaidOrderToKitchen(order: KdsOrderPayload): void {
  if (!ioInstance) {
    console.warn('[Socket.io] Attempted to emit new_order before Socket.io initialized');
    return;
  }

  ioInstance.to(KITCHEN_ROOM).emit('new_order', order);
}
