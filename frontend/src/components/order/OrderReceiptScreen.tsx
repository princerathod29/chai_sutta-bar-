'use client';

import { CheckCircle2, MapPin, PlusCircle, Receipt } from 'lucide-react';
import { formatINR, formatOrderTime, formatShortOrderId } from '@/lib/format';
import { OrderPayload } from '@/lib/types';

interface OrderReceiptScreenProps {
  order: OrderPayload;
  onOrderMore: () => void;
}

export function OrderReceiptScreen({ order, onOrderMore }: OrderReceiptScreenProps) {
  return (
    <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-3xl bg-white border border-stone-200 shadow-sm overflow-hidden">
        {/* Success Banner */}
        <div className="bg-emerald-600 px-6 py-8 text-center text-white">
          <div className="mx-auto mb-3 h-14 w-14 rounded-full bg-white/20 flex items-center justify-center">
            <CheckCircle2 className="h-9 w-9 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Order Confirmed</h1>
          <p className="mt-2 text-sm text-emerald-50 leading-relaxed">
            Your order has been sent to the kitchen and will be served to{' '}
            <span className="font-bold text-white">Table {order.tableNumber}</span> shortly.
          </p>
        </div>

        {/* Receipt Details */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-stone-50 border border-stone-200/80 p-4 text-sm">
            <div>
              <p className="text-xs text-stone-500">Order ID</p>
              <p className="font-bold text-stone-900 font-mono">
                {formatShortOrderId(order.id)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-500">Order Time</p>
              <p className="font-semibold text-stone-900">{formatOrderTime(order.createdAt)}</p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Table</p>
              <p className="font-semibold text-stone-900 inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-cafe-600" />
                Table {order.tableNumber} ({order.floor})
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-500">Payment</p>
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                PAID
              </span>
            </div>
          </div>

          {/* Itemized Receipt */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
              <Receipt className="h-3.5 w-3.5" />
              Items Ordered
            </div>
            <ul className="divide-y divide-stone-100 border-t border-b border-stone-100">
              {order.items.map((item) => (
                <li key={item.id} className="py-3 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-cafe-100 px-1.5 text-xs font-bold text-cafe-900">
                      {item.quantity}x
                    </span>
                    <span className="font-medium text-stone-800">{item.name}</span>
                  </div>
                  <span className="font-semibold text-stone-900">
                    {formatINR(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-center justify-between text-base font-extrabold text-stone-900">
              <span>Total Paid</span>
              <span>{formatINR(order.totalAmount)}</span>
            </div>
          </div>

          <p className="text-[11px] text-center text-stone-400 font-mono">Ref: {order.id}</p>

          <button
            type="button"
            onClick={onOrderMore}
            className="w-full rounded-2xl border border-cafe-300 bg-cafe-50 px-4 py-3 text-sm font-bold text-cafe-900 hover:bg-cafe-100 transition flex items-center justify-center gap-2"
          >
            <PlusCircle className="h-4 w-4" />
            Order More Items for Table {order.tableNumber}
          </button>
        </div>
      </div>
    </div>
  );
}
