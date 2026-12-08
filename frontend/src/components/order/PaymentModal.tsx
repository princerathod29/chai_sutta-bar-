'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { formatINR, formatShortOrderId } from '@/lib/format';
import { CheckoutResponse, OrderPayload, PaymentConfirmationResponse } from '@/lib/types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface PaymentModalProps {
  checkout: CheckoutResponse;
  onClose: () => void;
  onPaymentSuccess: (order: OrderPayload) => void;
}

const UPI_APPS = ['GPay', 'PhonePe', 'Paytm', 'BHIM UPI'] as const;

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PaymentModal({ checkout, onClose, onPaymentSuccess }: PaymentModalProps) {
  const { order, payment } = checkout;
  const [selectedUpiApp, setSelectedUpiApp] = useState<(typeof UPI_APPS)[number]>('GPay');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleMockPayment(simulateResult: 'SUCCESS' | 'FAILED') {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const response = await apiFetch<PaymentConfirmationResponse>('/api/payments/mock/confirm', {
        method: 'POST',
        body: JSON.stringify({
          gatewayOrderId: payment.gatewayOrderId,
          simulateResult,
        }),
      });

      if (response.status === 'PAID' && response.order) {
        onPaymentSuccess(response.order);
      } else {
        setErrorMsg(response.error ?? 'Payment was declined. Please try again.');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Network error while confirming mock payment. Please retry.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRazorpayCheckout() {
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setErrorMsg('Unable to load Razorpay Checkout SDK. Check your connection.');
        setSubmitting(false);
        return;
      }

      const razorpay = new window.Razorpay({
        key: payment.razorpayKeyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: order.totalAmount,
        currency: 'INR',
        name: 'Chai & Co. Cafe',
        description: `Table ${order.tableNumber} (${order.floor}) • ${formatShortOrderId(order.id)}`,
        order_id: payment.gatewayOrderId,
        theme: { color: '#c9642c' },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
        handler: async (rzpResp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await apiFetch<PaymentConfirmationResponse>(
              '/api/payments/razorpay/verify',
              {
                method: 'POST',
                body: JSON.stringify(rzpResp),
              }
            );
            if (verified.status === 'PAID' && verified.order) {
              onPaymentSuccess(verified.order);
            } else {
              setErrorMsg('Payment verification pending. Please contact counter.');
            }
          } catch (verifyErr) {
            setErrorMsg(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Failed to verify Razorpay payment signature.'
            );
          } finally {
            setSubmitting(false);
          }
        },
      });

      razorpay.on('payment.failed', () => {
        setErrorMsg('UPI payment failed or was cancelled. You can retry safely.');
        setSubmitting(false);
      });

      razorpay.open();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Razorpay checkout.');
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-stone-50">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-600" />
            <h2 id="payment-modal-title" className="text-base font-bold text-stone-900">
              {payment.paymentMode === 'MOCK' ? 'Mock UPI Payment' : 'UPI Checkout (Razorpay)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-full p-1.5 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700 disabled:opacity-50"
            aria-label="Close payment modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Amount & Order Summary Card */}
          <div className="rounded-2xl bg-cafe-50 border border-cafe-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-cafe-800 uppercase tracking-wide">
                Table {order.tableNumber} • {order.floor}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                Order {formatShortOrderId(order.id)} ({order.items.reduce((s, i) => s + i.quantity, 0)}{' '}
                items)
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-stone-500">Payable</p>
              <p className="text-2xl font-extrabold text-stone-900">
                {formatINR(order.totalAmount)}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {payment.paymentMode === 'MOCK' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>MOCK_PAYMENT_MODE=true:</strong> Test the full prepaid-only kitchen routing
                and receipt flow locally without live Razorpay keys.
              </div>

              <div>
                <p className="text-xs font-semibold text-stone-600 mb-2 flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5" /> Select UPI App (Simulated)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {UPI_APPS.map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => setSelectedUpiApp(app)}
                      disabled={submitting}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                        selectedUpiApp === app
                          ? 'border-cafe-600 bg-cafe-50 text-cafe-900 ring-1 ring-cafe-600'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleMockPayment('SUCCESS')}
                  className="w-full rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Pay {formatINR(order.totalAmount)} via {selectedUpiApp}
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleMockPayment('FAILED')}
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-stone-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Simulate Failed Payment (Won&apos;t notify kitchen)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-stone-600">
                Complete your UPI payment via Razorpay. Your order is sent to the ground-floor
                kitchen automatically once payment is confirmed.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleRazorpayCheckout}
                className="w-full rounded-2xl bg-cafe-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-cafe-700 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing Payment...
                  </>
                ) : (
                  <>Pay {formatINR(order.totalAmount)} with Razorpay UPI</>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
