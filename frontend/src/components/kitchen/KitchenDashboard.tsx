'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  LogOut,
  RefreshCw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiFetch, ApiError, SOCKET_BASE_URL } from '@/lib/api';
import { formatINR, formatOrderTime, formatShortOrderId } from '@/lib/format';
import { playKitchenChime, unlockKitchenAudio } from '@/lib/sound';
import { OrderPayload } from '@/lib/types';
import { KitchenLogin } from './KitchenLogin';

const KITCHEN_TOKEN_KEY = 'cafe_kds_kitchen_token';

type TabMode = 'pending' | 'completed';

function formatElapsed(isoDate: string, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `${hours}h ${mins}m ago`;
}

export function KitchenDashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [pendingOrders, setPendingOrders] = useState<OrderPayload[]>([]);
  const [completedOrders, setCompletedOrders] = useState<OrderPayload[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [servingOrderIds, setServingOrderIds] = useState<Record<string, boolean>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabMode>('pending');
  const [socketConnected, setSocketConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [recentOrderFlashId, setRecentOrderFlashId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Verify existing token on mount
  useEffect(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem(KITCHEN_TOKEN_KEY) : null;
    if (!stored) {
      setAuthChecked(true);
      return;
    }

    apiFetch<{ staff: { role: string } }>('/api/auth/me', { token: stored })
      .then((res) => {
        if (res.staff.role === 'kitchen' || res.staff.role === 'admin') {
          setToken(stored);
        } else {
          localStorage.removeItem(KITCHEN_TOKEN_KEY);
        }
      })
      .catch(() => {
        localStorage.removeItem(KITCHEN_TOKEN_KEY);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  // Tick every 30s so elapsed times stay current
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchOrders = useCallback(async (authToken: string) => {
    setLoadingOrders(true);
    setErrorBanner(null);
    try {
      const data = await apiFetch<{ pending: OrderPayload[]; completed: OrderPayload[] }>(
        '/api/kitchen/orders',
        { token: authToken }
      );
      setPendingOrders(data.pending);
      setCompletedOrders(data.completed);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        localStorage.removeItem(KITCHEN_TOKEN_KEY);
        setToken(null);
        return;
      }
      setErrorBanner(
        err instanceof ApiError ? err.message : 'Failed to load kitchen orders. Retrying...'
      );
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  // Socket.io connection with automatic reconnection + resync on reconnect
  useEffect(() => {
    if (!token) return;

    void fetchOrders(token);

    const socket: Socket = io(SOCKET_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on('connect', () => {
      setSocketConnected(true);
      setErrorBanner(null);
      // Re-sync paid orders in case any order arrived while Wi-Fi was disconnected
      void fetchOrders(token);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      if (err.message.toLowerCase().includes('unauthorized')) {
        localStorage.removeItem(KITCHEN_TOKEN_KEY);
        setToken(null);
      }
    });

    socket.on('new_order', (incomingOrder: OrderPayload) => {
      setPendingOrders((prev) => {
        if (prev.some((o) => o.id === incomingOrder.id)) {
          return prev;
        }
        return [...prev, incomingOrder];
      });

      setRecentOrderFlashId(incomingOrder.id);
      setTimeout(() => {
        setRecentOrderFlashId((current) => (current === incomingOrder.id ? null : current));
      }, 4500);

      if (soundEnabledRef.current) {
        void playKitchenChime();
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [token, fetchOrders]);

  async function handleMarkServed(orderId: string) {
    if (!token) return;
    setServingOrderIds((prev) => ({ ...prev, [orderId]: true }));
    setErrorBanner(null);

    try {
      const { order } = await apiFetch<{ order: OrderPayload }>(
        `/api/kitchen/orders/${orderId}/serve`,
        {
          method: 'PATCH',
          token,
        }
      );

      setPendingOrders((prev) => prev.filter((o) => o.id !== orderId));
      setCompletedOrders((prev) => [order, ...prev.filter((o) => o.id !== orderId)]);
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : 'Failed to mark order as served');
    } finally {
      setServingOrderIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  }

  async function handleToggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) {
      await unlockKitchenAudio();
      await playKitchenChime();
    }
  }

  function handleLogout() {
    localStorage.removeItem(KITCHEN_TOKEN_KEY);
    setToken(null);
    setPendingOrders([]);
    setCompletedOrders([]);
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center text-stone-300">
        <Loader2 className="h-7 w-7 animate-spin text-cafe-500" />
      </div>
    );
  }

  if (!token) {
    return (
      <KitchenLogin
        onSuccess={(newToken) => {
          localStorage.setItem(KITCHEN_TOKEN_KEY, newToken);
          setToken(newToken);
        }}
      />
    );
  }

  const displayedOrders = activeTab === 'pending' ? pendingOrders : completedOrders;

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col">
      {/* Top KDS Header */}
      <header className="sticky top-0 z-30 border-b border-stone-800 bg-stone-900/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-cafe-600 text-white flex items-center justify-center">
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                Ground-Floor Kitchen Display
              </h1>
              <div className="flex items-center gap-2 text-xs">
                {socketConnected ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                    <Wifi className="h-3.5 w-3.5" />
                    Live Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold animate-pulse">
                    <WifiOff className="h-3.5 w-3.5" />
                    Reconnecting to kitchen feed...
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleSound()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                soundEnabled
                  ? 'border-emerald-700/70 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/60'
                  : 'border-stone-700 bg-stone-800 text-stone-400 hover:text-white'
              }`}
              title="Toggle & test chime alert"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={() => void playKitchenChime()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-300 hover:bg-stone-700 hover:text-white transition"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Test Chime</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchOrders(token)}
              disabled={loadingOrders}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-300 hover:bg-stone-700 hover:text-white transition disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-semibold text-stone-300 hover:bg-red-950 hover:border-red-800 hover:text-red-300 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>

        {/* Pending / Completed Tabs */}
        <div className="mx-auto max-w-7xl px-4 pb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`rounded-xl px-4 py-2 text-sm font-extrabold transition flex items-center gap-2 ${
              activeTab === 'pending'
                ? 'bg-cafe-600 text-white shadow-sm'
                : 'bg-stone-800 text-stone-400 hover:text-white'
            }`}
          >
            Pending Prep
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === 'pending' ? 'bg-white/20 text-white' : 'bg-stone-700 text-stone-300'
              }`}
            >
              {pendingOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={`rounded-xl px-4 py-2 text-sm font-extrabold transition flex items-center gap-2 ${
              activeTab === 'completed'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-stone-800 text-stone-400 hover:text-white'
            }`}
          >
            Completed (Served)
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === 'completed'
                  ? 'bg-white/20 text-white'
                  : 'bg-stone-700 text-stone-300'
              }`}
            >
              {completedOrders.length}
            </span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl w-full flex-1 px-4 py-6">
        {errorBanner && (
          <div className="mb-4 rounded-2xl border border-red-800 bg-red-950/70 px-4 py-3 text-sm text-red-200">
            {errorBanner}
          </div>
        )}

        {displayedOrders.length === 0 ? (
          <div className="rounded-3xl border border-stone-800 bg-stone-900/60 p-12 text-center">
            <ChefHat className="h-10 w-10 text-stone-600 mx-auto mb-3" />
            <p className="text-base font-bold text-stone-300">
              {activeTab === 'pending'
                ? 'All caught up! Waiting for new paid orders...'
                : 'No served orders yet today.'}
            </p>
            <p className="text-xs text-stone-500 mt-1">
              Only verified PAID orders appear on this screen automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayedOrders.map((order) => {
              const isFlashing = recentOrderFlashId === order.id;
              const isServing = Boolean(servingOrderIds[order.id]);

              return (
                <article
                  key={order.id}
                  className={`rounded-3xl border flex flex-col justify-between overflow-hidden transition ${
                    isFlashing
                      ? 'border-amber-400 bg-stone-900 ring-2 ring-amber-400/60 shadow-xl'
                      : order.orderStatus === 'SERVED'
                        ? 'border-stone-800 bg-stone-900/60 opacity-85'
                        : 'border-stone-700 bg-stone-900 shadow-md'
                  }`}
                >
                  <div>
                    {/* Highlighted Table Number & Time Header */}
                    <div
                      className={`px-5 py-3.5 flex items-center justify-between border-b ${
                        order.orderStatus === 'SERVED'
                          ? 'bg-stone-800/70 border-stone-800'
                          : 'bg-cafe-600/20 border-cafe-500/30'
                      }`}
                    >
                      <div>
                        <span className="inline-flex items-center rounded-xl bg-cafe-500 px-3 py-1 text-base font-black text-white tracking-tight">
                          TABLE {order.tableNumber}
                        </span>
                        <span className="ml-2 text-xs font-semibold text-stone-400">
                          {order.floor}
                        </span>
                      </div>

                      <div className="text-right">
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-stone-200">
                          <Clock className="h-3.5 w-3.5 text-cafe-400" />
                          {formatOrderTime(order.createdAt)}
                        </div>
                        <p className="text-[11px] text-stone-400">
                          {formatElapsed(order.createdAt, nowMs)}
                        </p>
                      </div>
                    </div>

                    {/* Items & Quantities */}
                    <div className="px-5 py-4">
                      <div className="flex items-center justify-between text-[11px] font-mono text-stone-500 mb-3">
                        <span>{formatShortOrderId(order.id)}</span>
                        <span className="text-emerald-400 font-sans font-bold">
                          PAID • {formatINR(order.totalAmount)}
                        </span>
                      </div>

                      <ul className="space-y-2.5">
                        {order.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-stone-800/70 px-3.5 py-2.5"
                          >
                            <div className="flex items-center gap-3">
                              <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-amber-400 px-2 text-sm font-black text-stone-950">
                                {item.quantity}x
                              </span>
                              <span className="text-base font-bold text-white">{item.name}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Single Mark as Served Action */}
                  <div className="px-5 pb-5 pt-1">
                    {order.orderStatus === 'RECEIVED' ? (
                      <button
                        type="button"
                        disabled={isServing}
                        onClick={() => void handleMarkServed(order.id)}
                        className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white hover:bg-emerald-500 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {isServing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-5 w-5" />
                        )}
                        Mark as Served
                      </button>
                    ) : (
                      <div className="w-full rounded-2xl border border-emerald-800/60 bg-emerald-950/40 py-2.5 text-center text-xs font-bold text-emerald-300 flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" />
                        Served to Table {order.tableNumber}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
