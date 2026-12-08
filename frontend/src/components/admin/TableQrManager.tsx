'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { TableInfo } from '@/lib/types';

interface TableQrManagerProps {
  token: string;
  onUnauthorized: () => void;
}

export function TableQrManager({ token, onUnauthorized }: TableQrManagerProps) {
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [baseDomain, setBaseDomain] = useState(
    process.env.NEXT_PUBLIC_APP_DOMAIN || 'http://localhost:3000'
  );

  // Single vs bulk creation state
  const [fromTable, setFromTable] = useState('16');
  const [toTable, setToTable] = useState('20');
  const [floor, setFloor] = useState('1st Floor');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && !process.env.NEXT_PUBLIC_APP_DOMAIN) {
      setBaseDomain(window.location.origin);
    }
  }, []);

  const loadTables = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ tables: TableInfo[] }>('/api/admin/tables', { token });
      setTables(data.tables);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Failed to load tables');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadTables();
  }, [loadTables]);

  // Regenerate PNG QR data URLs whenever tables or baseDomain change
  useEffect(() => {
    let cancelled = false;
    const cleanDomain = baseDomain.replace(/\/$/, '');

    async function generateAll() {
      const entries = await Promise.all(
        tables.map(async (table) => {
          const url = `${cleanDomain}/order?table=${table.tableNumber}`;
          const dataUrl = await QRCode.toDataURL(url, {
            width: 512,
            margin: 2,
            color: {
              dark: '#1c1917',
              light: '#ffffff',
            },
          });
          return [table.id, dataUrl] as const;
        })
      );

      if (!cancelled) {
        setQrMap(Object.fromEntries(entries));
      }
    }

    if (tables.length > 0) {
      void generateAll();
    } else {
      setQrMap({});
    }

    return () => {
      cancelled = true;
    };
  }, [tables, baseDomain]);

  async function handleAddTables(e: FormEvent) {
    e.preventDefault();
    const start = Number(fromTable);
    const end = toTable.trim() ? Number(toTable) : start;

    if (!Number.isInteger(start) || start <= 0 || !Number.isInteger(end) || end < start) {
      setError('Enter a valid table number or range (e.g. 16 to 20).');
      return;
    }

    setCreating(true);
    setError(null);

    try {
      if (start === end) {
        await apiFetch<{ table: TableInfo }>('/api/admin/tables', {
          method: 'POST',
          token,
          body: JSON.stringify({
            tableNumber: start,
            floor: floor.trim() || '1st Floor',
            isActive: true,
          }),
        });
      } else {
        await apiFetch<{ tables: TableInfo[] }>('/api/admin/tables', {
          method: 'POST',
          token,
          body: JSON.stringify({
            fromTable: start,
            toTable: end,
            floor: floor.trim() || '1st Floor',
          }),
        });
      }
      await loadTables();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Unable to add table(s)');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleTableActive(table: TableInfo) {
    setError(null);
    try {
      const { table: updated } = await apiFetch<{ table: TableInfo }>(
        `/api/admin/tables/${table.id}`,
        {
          method: 'PATCH',
          token,
          body: JSON.stringify({ isActive: !table.isActive }),
        }
      );
      setTables((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update table status');
    }
  }

  async function handleDeleteTable(table: TableInfo) {
    if (!window.confirm(`Delete Table ${table.tableNumber}?`)) return;
    setError(null);
    try {
      await apiFetch<void>(`/api/admin/tables/${table.id}`, {
        method: 'DELETE',
        token,
      });
      setTables((prev) => prev.filter((t) => t.id !== table.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete table');
    }
  }

  function downloadQr(table: TableInfo) {
    const dataUrl = qrMap[table.id];
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `table-${table.tableNumber}-qr.png`;
    link.click();
  }

  const cleanDomain = baseDomain.replace(/\/$/, '');

  return (
    <div className="space-y-6">
      {/* Controls (hidden when printing QR cards) */}
      <div className="print:hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-stone-900">
              Tables &amp; QR Code Generator
            </h2>
            <p className="text-xs text-stone-500">
              Generate downloadable PNGs or print table-tent QR cards pointing to{' '}
              <code className="font-mono text-stone-700">/order?table=&lt;number&gt;</code>
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-bold text-white hover:bg-stone-800 transition shrink-0"
          >
            <Printer className="h-4 w-4" />
            Print All QR Cards
          </button>
        </div>

        {/* Domain & Add Tables Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
              <Globe className="h-3.5 w-3.5 text-cafe-600" />
              QR Target Domain
            </label>
            <input
              type="url"
              value={baseDomain}
              onChange={(e) => setBaseDomain(e.target.value)}
              placeholder="https://cafe.yourdomain.com"
              className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-mono focus:border-cafe-500 focus:bg-white focus:outline-none"
            />
            <p className="text-[11px] text-stone-500">
              Preview link: <span className="font-mono">{cleanDomain}/order?table=1</span>
            </p>
          </div>

          <form
            onSubmit={handleAddTables}
            className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2"
          >
            <p className="text-xs font-bold text-stone-700">Add Table or Range (e.g. 16 to 20)</p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min="1"
                value={fromTable}
                onChange={(e) => setFromTable(e.target.value)}
                placeholder="From #"
                className="w-24 rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
                required
              />
              <span className="text-xs text-stone-400">to</span>
              <input
                type="number"
                min="1"
                value={toTable}
                onChange={(e) => setToTable(e.target.value)}
                placeholder="To #"
                className="w-24 rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
              />
              <input
                type="text"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="1st Floor"
                className="flex-1 min-w-[110px] rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1 rounded-xl bg-cafe-600 px-3.5 py-2 text-sm font-bold text-white hover:bg-cafe-700 disabled:opacity-60"
              >
                {creating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add
              </button>
            </div>
          </form>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </div>

      {/* QR Grid (Print-ready) */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-cafe-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 print:grid-cols-3 print:gap-4">
          {tables.map((table) => {
            const targetUrl = `${cleanDomain}/order?table=${table.tableNumber}`;
            const qrDataUrl = qrMap[table.id];

            return (
              <div
                key={table.id}
                className={`rounded-2xl border bg-white p-4 flex flex-col items-center text-center shadow-sm break-inside-avoid ${
                  table.isActive ? 'border-stone-200' : 'border-stone-200 opacity-60'
                }`}
              >
                <div className="w-full flex items-center justify-between mb-2 print:justify-center">
                  <span className="text-sm font-extrabold text-stone-900">
                    Table {table.tableNumber}
                  </span>
                  <span className="text-[11px] font-semibold text-stone-500 print:ml-2">
                    {table.floor}
                  </span>
                </div>

                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for Table ${table.tableNumber}`}
                    className="h-40 w-40 rounded-xl border border-stone-100"
                  />
                ) : (
                  <div className="h-40 w-40 rounded-xl bg-stone-100 flex items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-stone-400" />
                  </div>
                )}

                <p className="mt-2 text-[11px] font-medium text-stone-600">
                  Scan to Order • Paid UPI Only
                </p>
                <p className="text-[10px] text-stone-400 font-mono truncate max-w-full mt-0.5 print:hidden">
                  {targetUrl}
                </p>

                <div className="mt-3 w-full flex items-center justify-between gap-1.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => downloadQr(table)}
                    disabled={!qrDataUrl}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-cafe-50 border border-cafe-200 px-2.5 py-1.5 text-xs font-bold text-cafe-800 hover:bg-cafe-100 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PNG
                  </button>

                  <a
                    href={`/order?table=${table.tableNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center rounded-xl border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100"
                    title="Open table menu"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>

                  <button
                    type="button"
                    onClick={() => void handleToggleTableActive(table)}
                    className={`rounded-xl px-2 py-1.5 text-[11px] font-bold border ${
                      table.isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-stone-200 bg-stone-100 text-stone-600'
                    }`}
                  >
                    {table.isActive ? 'Active' : 'Disabled'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteTable(table)}
                    className="rounded-xl border border-stone-200 p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete table"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
