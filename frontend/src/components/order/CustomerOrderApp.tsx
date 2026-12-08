'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ChevronUp,
  Loader2,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { CheckoutResponse, MenuItem, OrderPayload, TableInfo } from '@/lib/types';
import { MenuItemThumbnail } from './MenuItemThumbnail';
import { OrderReceiptScreen } from './OrderReceiptScreen';
import { PaymentModal } from './PaymentModal';

const PREFERRED_CATEGORY_ORDER = ['Chai', 'Coffee', 'Snacks', 'Cold Drinks'];

export function CustomerOrderApp() {
  const searchParams = useSearchParams();
  const tableParam = searchParams.get('table');
  const parsedTableNumber = tableParam ? Number(tableParam) : NaN;
  const isValidTableParam = Number.isInteger(parsedTableNumber) && parsedTableNumber > 0;

  const [table, setTable] = useState<TableInfo | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [isCartOpen, setIsCartOpen] = useState(false);

  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<CheckoutResponse | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderPayload | null>(null);

  const fetchMenuAndTable = useCallback(async () => {
    if (!isValidTableParam) {
      setLoading(false);
      setLoadError('Invalid or missing table number in QR link.');
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const [tableRes, menuRes] = await Promise.all([
        apiFetch<{ table: TableInfo }>(`/api/tables/${parsedTableNumber}`),
        apiFetch<{ items: MenuItem[] }>('/api/menu'),
      ]);
      setTable(tableRes.table);
      setMenuItems(menuRes.items);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load cafe menu right now. Please ask a staff member.'
      );
    } finally {
      setLoading(false);
    }
  }, [isValidTableParam, parsedTableNumber]);

  useEffect(() => {
    void fetchMenuAndTable();
  }, [fetchMenuAndTable]);

  const refreshMenuAvailability = useCallback(async () => {
    try {
      const menuRes = await apiFetch<{ items: MenuItem[] }>('/api/menu');
      setMenuItems(menuRes.items);
    } catch {
      // Non-fatal silent refresh
    }
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menuItems.map((m) => m.category)));
    unique.sort((a, b) => {
      const idxA = PREFERRED_CATEGORY_ORDER.indexOf(a);
      const idxB = PREFERRED_CATEGORY_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
    return ['All', ...unique];
  }, [menuItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false);
      return matchesCategory && matchesQuery;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const menuById = useMemo(
    () => new Map(menuItems.map((item) => [item.id, item])),
    [menuItems]
  );

  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([menuItemId, quantity]) => {
        const item = menuById.get(menuItemId);
        return item ? { item, quantity } : null;
      })
      .filter((entry): entry is { item: MenuItem; quantity: number } => entry !== null);
  }, [cart, menuById]);

  const cartCount = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartEntries]
  );

  const cartPreviewTotal = useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [cartEntries]
  );

  function incrementItem(menuItemId: string) {
    setCart((prev) => ({
      ...prev,
      [menuItemId]: (prev[menuItemId] ?? 0) + 1,
    }));
  }

  function decrementItem(menuItemId: string) {
    setCart((prev) => {
      const current = prev[menuItemId] ?? 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[menuItemId];
        return next;
      }
      return { ...prev, [menuItemId]: current - 1 };
    });
  }

  async function handleCheckout() {
    if (!table || cartEntries.length === 0) return;

    setCheckoutLoading(true);
    setCheckoutError(null);

    try {
      const payload = await apiFetch<CheckoutResponse>('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          tableNumber: table.tableNumber,
          items: cartEntries.map(({ item, quantity }) => ({
            menuItemId: item.id,
            quantity,
          })),
        }),
      });

      setIsCartOpen(false);
      setPendingCheckout(payload);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ITEMS_UNAVAILABLE') {
        await refreshMenuAvailability();
      }
      setCheckoutError(
        err instanceof ApiError
          ? err.message
          : 'Could not initiate checkout. Please try again.'
      );
    } finally {
      setCheckoutLoading(false);
    }
  }

  // Static Order Confirmed receipt screen
  if (confirmedOrder) {
    return (
      <OrderReceiptScreen
        order={confirmedOrder}
        onOrderMore={() => {
          setConfirmedOrder(null);
          void refreshMenuAvailability();
        }}
      />
    );
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-stone-50 px-4">
        <Loader2 className="h-8 w-8 animate-spin text-cafe-600 mb-3" />
        <p className="text-sm font-medium text-stone-600">Loading your table menu...</p>
      </div>
    );
  }

  // Invalid or inactive table QR state
  if (loadError || !table) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 px-4">
        <div className="w-full max-w-sm rounded-3xl bg-white border border-stone-200 p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <QrCode className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-stone-900">Table Not Found</h1>
          <p className="mt-1.5 text-sm text-stone-600">
            {loadError ?? 'Please scan the QR code placed on your cafe table to begin ordering.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-28">
      {/* Persistent Locked Table Banner */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200 shadow-sm">
        <div className="bg-cafe-700 text-white px-4 py-2.5">
          <div className="mx-auto max-w-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <MapPin className="h-4 w-4 text-cafe-200 shrink-0" />
              <span>
                Ordering for Table {table.tableNumber} – {table.floor}
              </span>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase">
              Table Locked
            </span>
          </div>
        </div>

        {/* Cafe Brand + Search + Category Tabs */}
        <div className="mx-auto max-w-xl px-4 pt-3 pb-2 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-extrabold text-stone-900 tracking-tight">
                Chai &amp; Co. Menu
              </h1>
              <p className="text-xs text-stone-500">Freshly prepared on Ground Floor • Table Service</p>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chai, coffee, maggi, snacks..."
              className="w-full rounded-2xl border border-stone-200 bg-stone-100/80 pl-10 pr-9 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-cafe-500 focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {categories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-stone-900 text-white shadow-sm'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Menu List */}
      <main className="mx-auto max-w-xl px-4 pt-4 space-y-3">
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl bg-white border border-stone-200 p-8 text-center">
            <p className="text-sm font-semibold text-stone-700">No items match your search.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="mt-2 text-xs font-bold text-cafe-700 hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredItems.map((item) => {
            const qty = cart[item.id] ?? 0;
            const unavailable = !item.isAvailable;

            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-3.5 flex items-center gap-3.5 transition ${
                  unavailable
                    ? 'bg-stone-100/80 border-stone-200 opacity-65'
                    : 'bg-white border-stone-200 shadow-sm'
                }`}
              >
                <MenuItemThumbnail
                  name={item.name}
                  category={item.category}
                  imageUrl={item.imageUrl}
                  isAvailable={item.isAvailable}
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-stone-900 text-sm sm:text-base leading-snug">
                      {item.name}
                    </h2>
                  </div>

                  {item.description && (
                    <p className="mt-0.5 text-xs text-stone-500 line-clamp-2">{item.description}</p>
                  )}

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-stone-900">
                        {formatINR(item.price)}
                      </span>
                      {unavailable ? (
                        <span className="inline-flex items-center rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-stone-600">
                          Out of Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Available
                        </span>
                      )}
                    </div>

                    {unavailable ? (
                      <button
                        type="button"
                        disabled
                        className="rounded-xl bg-stone-200 px-3.5 py-1.5 text-xs font-bold text-stone-500 cursor-not-allowed"
                      >
                        Unavailable
                      </button>
                    ) : qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => incrementItem(item.id)}
                        className="rounded-xl border border-cafe-600 bg-cafe-50 px-4 py-1.5 text-xs font-extrabold text-cafe-800 hover:bg-cafe-100 active:scale-95 transition"
                      >
                        + Add
                      </button>
                    ) : (
                      <div className="inline-flex items-center rounded-xl bg-cafe-600 text-white shadow-sm">
                        <button
                          type="button"
                          onClick={() => decrementItem(item.id)}
                          className="p-2 hover:bg-cafe-700 rounded-l-xl transition"
                          aria-label={`Remove one ${item.name}`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-extrabold tabular-nums">{qty}</span>
                        <button
                          type="button"
                          onClick={() => incrementItem(item.id)}
                          className="p-2 hover:bg-cafe-700 rounded-r-xl transition"
                          aria-label={`Add one ${item.name}`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </main>

      {/* Floating Bottom Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4 bg-gradient-to-t from-stone-100 via-stone-100/90 to-transparent pointer-events-none">
          <div className="mx-auto max-w-xl pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                setCheckoutError(null);
                setIsCartOpen(true);
              }}
              className="w-full rounded-2xl bg-stone-900 text-white px-4 py-3.5 shadow-xl flex items-center justify-between hover:bg-stone-800 active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-cafe-600 flex items-center justify-center">
                  <ShoppingBag className="h-4 w-4 text-white" />
                </div>
                <div className="text-left">
                  <p className="text-xs text-stone-300 font-medium">
                    {cartCount} {cartCount === 1 ? 'item' : 'items'} • Table {table.tableNumber}
                  </p>
                  <p className="text-base font-extrabold">{formatINR(cartPreviewTotal)}</p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-xl bg-cafe-600 px-3.5 py-2 text-xs font-extrabold text-white">
                View Cart
                <ChevronUp className="h-4 w-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Checkout Summary Bottom Sheet */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Cart and Checkout Summary"
        >
          <div className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
              <div>
                <h2 className="text-base font-extrabold text-stone-900">Your Order Summary</h2>
                <p className="text-xs text-stone-500">
                  Serving to Table {table.tableNumber} – {table.floor}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCart({});
                    setIsCartOpen(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-stone-500 hover:bg-stone-100 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </button>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
                  className="rounded-full p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  aria-label="Close cart"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {checkoutError && (
                <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {cartEntries.map(({ item, quantity }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2 border-b border-stone-100 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-stone-900 truncate">{item.name}</p>
                    <p className="text-xs text-stone-500">{formatINR(item.price)} each</p>
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-stone-200 bg-stone-50">
                    <button
                      type="button"
                      onClick={() => decrementItem(item.id)}
                      className="p-1.5 text-stone-700 hover:bg-stone-200 rounded-l-xl"
                      aria-label={`Decrease ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2.5 text-xs font-extrabold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => incrementItem(item.id)}
                      className="p-1.5 text-stone-700 hover:bg-stone-200 rounded-r-xl"
                      aria-label={`Increase ${item.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="w-16 text-right text-sm font-extrabold text-stone-900">
                    {formatINR(item.price * quantity)}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-stone-100 bg-stone-50 px-5 py-4 space-y-3 rounded-b-3xl">
              <div className="flex items-center justify-between text-sm">
                <span className="text-stone-600 font-medium">Order Total</span>
                <span className="text-lg font-extrabold text-stone-900">
                  {formatINR(cartPreviewTotal)}
                </span>
              </div>

              <button
                type="button"
                disabled={checkoutLoading || cartEntries.length === 0}
                onClick={handleCheckout}
                className="w-full rounded-2xl bg-cafe-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm hover:bg-cafe-700 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {checkoutLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying Prices &amp; Creating Order...
                  </>
                ) : (
                  <>Proceed to Pay {formatINR(cartPreviewTotal)}</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal (Mock UPI or Razorpay) */}
      {pendingCheckout && (
        <PaymentModal
          checkout={pendingCheckout}
          onClose={() => setPendingCheckout(null)}
          onPaymentSuccess={(paidOrder) => {
            setPendingCheckout(null);
            setCart({});
            setConfirmedOrder(paidOrder);
          }}
        />
      )}
    </div>
  );
}
