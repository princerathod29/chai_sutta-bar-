'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ChefHat,
  Loader2,
  LogOut,
  QrCode,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { AdminLogin } from './AdminLogin';
import { MenuManager } from './MenuManager';
import { TableQrManager } from './TableQrManager';

const ADMIN_TOKEN_KEY = 'cafe_kds_admin_token';

type AdminTab = 'menu' | 'tables';

export function AdminDashboard() {
  const [token, setToken] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('menu');

  useEffect(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem(ADMIN_TOKEN_KEY) : null;
    if (!stored) {
      setAuthChecked(true);
      return;
    }

    apiFetch<{ staff: { role: string } }>('/api/auth/me', { token: stored })
      .then((res) => {
        if (res.staff.role === 'admin') {
          setToken(stored);
        } else {
          localStorage.removeItem(ADMIN_TOKEN_KEY);
        }
      })
      .catch(() => {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  function handleLogout() {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken(null);
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <Loader2 className="h-7 w-7 animate-spin text-cafe-600" />
      </div>
    );
  }

  if (!token) {
    return (
      <AdminLogin
        onSuccess={(newToken) => {
          localStorage.setItem(ADMIN_TOKEN_KEY, newToken);
          setToken(newToken);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-cafe-600 text-white flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-stone-900">Chai &amp; Co. Admin</h1>
              <p className="text-xs text-stone-500">Menu Stock, Tables &amp; QR Codes</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/kitchen"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100"
            >
              <ChefHat className="h-3.5 w-3.5" />
              Kitchen KDS
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-2 text-xs font-bold text-stone-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-4 flex gap-2 border-t border-stone-100">
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
              activeTab === 'menu'
                ? 'border-cafe-600 text-cafe-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            Menu Management
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tables')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
              activeTab === 'tables'
                ? 'border-cafe-600 text-cafe-700'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <QrCode className="h-4 w-4" />
            Tables &amp; QR Generator
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {activeTab === 'menu' ? (
          <MenuManager token={token} onUnauthorized={handleLogout} />
        ) : (
          <TableQrManager token={token} onUnauthorized={handleLogout} />
        )}
      </main>
    </div>
  );
}
