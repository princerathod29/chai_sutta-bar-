import Link from 'next/link';
import { ChefHat, QrCode, ShieldCheck, UtensilsCrossed } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-cafe-50 to-stone-100 px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-sm border border-stone-200">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-12 w-12 rounded-2xl bg-cafe-600 text-white flex items-center justify-center shadow-sm">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-stone-900">Chai &amp; Co. Cafe System</h1>
            <p className="text-sm text-stone-500">2-Floor QR Ordering &amp; Kitchen Display</p>
          </div>
        </div>

        <div className="space-y-3">
          <Link
            href="/order?table=1"
            className="flex items-center justify-between rounded-2xl border border-cafe-200 bg-cafe-50/70 p-4 hover:bg-cafe-100/70 transition"
          >
            <div className="flex items-center gap-3">
              <QrCode className="h-5 w-5 text-cafe-700" />
              <div>
                <p className="font-semibold text-stone-900">Customer Table Menu</p>
                <p className="text-xs text-stone-600">Preview mobile ordering (/order?table=1)</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-cafe-700">Open &rarr;</span>
          </Link>

          <Link
            href="/kitchen"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4 hover:bg-stone-100 transition"
          >
            <div className="flex items-center gap-3">
              <ChefHat className="h-5 w-5 text-stone-700" />
              <div>
                <p className="font-semibold text-stone-900">Kitchen Display System</p>
                <p className="text-xs text-stone-600">Ground-floor live paid orders (/kitchen)</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-stone-700">Open &rarr;</span>
          </Link>

          <Link
            href="/admin"
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-stone-50 p-4 hover:bg-stone-100 transition"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-stone-700" />
              <div>
                <p className="font-semibold text-stone-900">Admin Panel &amp; QR Codes</p>
                <p className="text-xs text-stone-600">Menu stock, tables, &amp; QR generator (/admin)</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-stone-700">Open &rarr;</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
