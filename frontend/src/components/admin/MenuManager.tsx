'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { MenuItem } from '@/lib/types';

interface MenuManagerProps {
  token: string;
  onUnauthorized: () => void;
}

const DEFAULT_CATEGORIES = ['Chai', 'Coffee', 'Snacks', 'Cold Drinks'];

interface MenuFormState {
  name: string;
  category: string;
  description: string;
  priceRupees: string;
  imageUrl: string;
  isAvailable: boolean;
}

const EMPTY_FORM: MenuFormState = {
  name: '',
  category: 'Chai',
  description: '',
  priceRupees: '',
  imageUrl: '',
  isAvailable: true,
};

export function MenuManager({ token, onUnauthorized }: MenuManagerProps) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [form, setForm] = useState<MenuFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ items: MenuItem[] }>('/api/admin/menu', { token });
      setItems(data.items);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Failed to load menu items');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  function openCreateModal() {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(item: MenuItem) {
    setEditingItem(item);
    setForm({
      name: item.name,
      category: item.category,
      description: item.description ?? '',
      priceRupees: (item.price / 100).toString(),
      imageUrl: item.imageUrl ?? '',
      isAvailable: item.isAvailable,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleToggleAvailability(item: MenuItem) {
    setTogglingId(item.id);
    setError(null);
    try {
      const nextAvailability = !item.isAvailable;
      const { item: updated } = await apiFetch<{ item: MenuItem }>(
        `/api/admin/menu/${item.id}/availability`,
        {
          method: 'PATCH',
          token,
          body: JSON.stringify({ isAvailable: nextAvailability }),
        }
      );
      setItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Failed to update stock status');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSaveItem(e: FormEvent) {
    e.preventDefault();
    const rupees = Number(form.priceRupees);
    if (!Number.isFinite(rupees) || rupees <= 0) {
      setError('Enter a valid positive price in ₹');
      return;
    }

    const payload = {
      name: form.name.trim(),
      category: form.category.trim(),
      description: form.description.trim() || null,
      price: Math.round(rupees * 100),
      imageUrl: form.imageUrl.trim() || null,
      isAvailable: form.isAvailable,
    };

    setSaving(true);
    setError(null);

    try {
      if (editingItem) {
        const { item: updated } = await apiFetch<{ item: MenuItem }>(
          `/api/admin/menu/${editingItem.id}`,
          {
            method: 'PUT',
            token,
            body: JSON.stringify(payload),
          }
        );
        setItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      } else {
        const { item: created } = await apiFetch<{ item: MenuItem }>('/api/admin/menu', {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        });
        setItems((prev) => [...prev, created]);
      }
      setModalOpen(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Failed to save menu item');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(item: MenuItem) {
    if (!window.confirm(`Delete "${item.name}" from the menu?`)) return;
    setError(null);
    try {
      await apiFetch<void>(`/api/admin/menu/${item.id}`, {
        method: 'DELETE',
        token,
      });
      setItems((prev) => prev.filter((m) => m.id !== item.id));
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Unable to delete item');
    }
  }

  const filtered = items.filter((item) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const inStockCount = items.filter((i) => i.isAvailable).length;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-stone-900">Menu &amp; Stock Control</h2>
          <p className="text-xs text-stone-500">
            {inStockCount} of {items.length} items currently In Stock • Toggles update customer
            menus immediately
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter items..."
              className="w-full rounded-xl border border-stone-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cafe-600 px-4 py-2 text-sm font-bold text-white hover:bg-cafe-700 transition shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-cafe-600" />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs font-bold uppercase tracking-wider text-stone-500">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock Status (One-Tap)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-stone-900">{item.name}</p>
                      {item.description && (
                        <p className="text-xs text-stone-500 line-clamp-1 max-w-xs">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                        {item.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-stone-900">
                      {formatINR(item.price)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={togglingId === item.id}
                        onClick={() => void handleToggleAvailability(item)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                          item.isAvailable
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                        }`}
                      >
                        {togglingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : item.isAvailable ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {item.isAvailable ? 'In Stock' : 'Out of Stock'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 hover:border-red-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-stone-500">
                      No menu items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
              <h3 className="text-base font-extrabold text-stone-900">
                {editingItem ? 'Edit Menu Item' : 'Add New Menu Item'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Kulhad Chai"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    list="cafe-categories"
                    required
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
                  />
                  <datalist id="cafe-categories">
                    {DEFAULT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Price (in ₹)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    required
                    value={form.priceRupees}
                    onChange={(e) => setForm((f) => ({ ...f, priceRupees: e.target.value }))}
                    placeholder="40"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Short description shown on customer menu"
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Image URL (optional)
                </label>
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm focus:border-cafe-500 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isAvailable}
                  onChange={(e) => setForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                  className="rounded border-stone-300 text-cafe-600 focus:ring-cafe-500"
                />
                Available (In Stock)
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-cafe-600 px-4 py-2 text-sm font-bold text-white hover:bg-cafe-700 disabled:opacity-60 flex items-center gap-1.5"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingItem ? 'Save Changes' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
