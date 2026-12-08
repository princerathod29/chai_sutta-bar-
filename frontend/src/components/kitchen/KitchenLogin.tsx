'use client';

import { FormEvent, useState } from 'react';
import { ChefHat, Delete, KeyRound, Loader2 } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { unlockKitchenAudio } from '@/lib/sound';

interface KitchenLoginProps {
  onSuccess: (token: string) => void;
}

export function KitchenLogin({ onSuccess }: KitchenLoginProps) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitPin(pinValue: string) {
    if (!pinValue.trim()) {
      setError('Enter the kitchen PIN');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Unlock audio context on login button gesture
      await unlockKitchenAudio().catch(() => false);
      const data = await apiFetch<{ token: string }>('/api/auth/kitchen/login', {
        method: 'POST',
        body: JSON.stringify({ pin: pinValue.trim() }),
      });
      onSuccess(data.token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to verify kitchen PIN');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitPin(pin);
  }

  function appendDigit(digit: string) {
    if (pin.length >= 12) return;
    setPin((prev) => prev + digit);
    setError(null);
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-stone-900 border border-stone-800 p-6 shadow-2xl">
        <div className="text-center mb-6">
          <div className="mx-auto mb-3 h-14 w-14 rounded-2xl bg-cafe-600/20 border border-cafe-500/40 text-cafe-400 flex items-center justify-center">
            <ChefHat className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-white">Kitchen Display System</h1>
          <p className="text-xs text-stone-400 mt-1">Ground Floor Counter • Enter Kitchen PIN</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-500" />
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError(null);
              }}
              placeholder="Enter PIN (default: 1234)"
              autoFocus
              className="w-full rounded-2xl border border-stone-700 bg-stone-950 pl-10 pr-4 py-3 text-center text-lg font-bold tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-xs placeholder:font-normal placeholder:text-stone-500 focus:border-cafe-500 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-950/60 border border-red-800/70 px-3 py-2 text-xs text-red-300 text-center">
              {error}
            </p>
          )}

          {/* Touch-friendly keypad for kitchen tablets */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                className="rounded-2xl bg-stone-800 py-3 text-base font-bold text-white hover:bg-stone-700 active:scale-95 transition"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin('')}
              className="rounded-2xl bg-stone-800/60 py-3 text-xs font-semibold text-stone-400 hover:bg-stone-800 hover:text-white transition"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              className="rounded-2xl bg-stone-800 py-3 text-base font-bold text-white hover:bg-stone-700 active:scale-95 transition"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => setPin((prev) => prev.slice(0, -1))}
              aria-label="Backspace"
              className="rounded-2xl bg-stone-800/60 py-3 flex items-center justify-center text-stone-300 hover:bg-stone-800 hover:text-white transition"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-cafe-600 py-3.5 text-sm font-extrabold text-white hover:bg-cafe-500 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Unlocking KDS...
              </>
            ) : (
              'Open Kitchen Display'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
