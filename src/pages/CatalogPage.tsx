import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { SupplierSelect } from '../components/SupplierSelect';
import type { PaginatedResponse, Product } from '../types';

interface ProductsResponse extends PaginatedResponse<Product> {
  filters: { proveedores: string[]; marcas: string[] };
}

export function CatalogPage() {
  const { isPrivileged } = useAuth();
  const [data, setData] = useState<ProductsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [marca, setMarca] = useState('');
  const [inStock, setInStock] = useState(false);
  const [staleOnly, setStaleOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '25',
        ...(q ? { q } : {}),
        ...(proveedor ? { proveedor } : {}),
        ...(marca ? { marca } : {}),
        ...(inStock ? { inStock: 'true' } : {}),
        ...(staleOnly ? { staleOnly: 'true' } : {}),
      });
      const res = await api.get<ProductsResponse>(`/api/products?${params.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [page, q, proveedor, marca, inStock, staleOnly]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        await api.patch(`/api/products/${editing.id}`, editing);
      } else {
        await api.post('/api/products', editing);
      }
      setEditing(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!window.confirm(`¿Desactivar el producto ${p.codigo}?`)) return;
    await api.delete(`/api/products/${p.id}`);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Catálogo de Productos</h1>
          <p className="text-sm text-slate-500">
            {isPrivileged
              ? 'Vista completa con costos base y precios de referencia'
              : 'Precios de referencia vigentes en USD'}
          </p>
        </div>
        {isPrivileged && (
          <button
            onClick={() =>
              setEditing({
                codigo: '',
                descripcion: '',
                marca: '',
                proveedor: 'MANUAL',
                costoBaseUsd: 0,
                iva: 21,
                stockTotal: 0,
              })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white hover:bg-[#008ec4]"
          >
            <Plus className="h-4 w-4" /> Nuevo Producto
          </button>
        )}
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Código, descripción o marca..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#00a3e0]"
          />
        </div>
        <select
          value={proveedor}
          onChange={(e) => {
            setProveedor(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos los proveedores</option>
          {data?.filters.proveedores.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          value={marca}
          onChange={(e) => {
            setMarca(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todas las marcas</option>
          {data?.filters.marcas.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => {
              setInStock(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-slate-300"
          />
          Solo con stock
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-amber-800">
          <input
            type="checkbox"
            checked={staleOnly}
            onChange={(e) => {
              setStaleOnly(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-amber-300"
          />
          Precios desactualizados
        </label>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Descripción</th>
                <th className="px-4 py-3">Proveedor / Marca</th>
                {isPrivileged && <th className="px-4 py-3 text-right">Costo Base</th>}
                <th className="px-4 py-3 text-right">Precio Ref. USD</th>
                <th className="px-4 py-3 text-center">Act. Precio</th>
                <th className="px-4 py-3 text-center">IVA</th>
                <th className="px-4 py-3 text-center">Stock</th>
                {isPrivileged && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td
                    colSpan={isPrivileged ? 8 : 6}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Cargando catálogo...
                  </td>
                </tr>
              )}
              {!loading && data?.items.length === 0 && (
                <tr>
                  <td
                    colSpan={isPrivileged ? 8 : 6}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Sin productos para los filtros aplicados.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#112240]">
                      {p.codigo}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800">{p.descripcion}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {p.proveedor || '-'} / {p.marca || '-'}
                    </td>
                    {isPrivileged && (
                      <td className="px-4 py-2.5 text-right text-xs text-purple-700">
                        {formatMoney(p.costoBaseUsd, 'USD')}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                      {formatMoney(p.precioReferenciaUsd, 'USD')}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <div className="text-[11px] text-slate-500">
                        {formatDate(p.priceUpdatedAt)}
                      </div>
                      {p.isPriceStale && (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <AlertTriangle className="h-3 w-3" /> {p.priceAgeDays}d
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-center text-xs text-slate-600">{p.iva}%</td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          p.stockTotal > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.stockTotal}
                      </span>
                    </td>
                    {isPrivileged && (
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => setEditing(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(p)}
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              Página {data.page} de {data.totalPages} ({data.total} productos)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Producto */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg space-y-3 rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#112240]">
              {editing.id ? `Editar ${editing.codigo}` : 'Nuevo Producto'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Código *</label>
                <input
                  type="text"
                  required
                  value={editing.codigo || ''}
                  onChange={(e) => setEditing({ ...editing, codigo: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Marca</label>
                <input
                  type="text"
                  value={editing.marca || ''}
                  onChange={(e) => setEditing({ ...editing, marca: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Descripción *
              </label>
              <input
                type="text"
                required
                value={editing.descripcion || ''}
                onChange={(e) => setEditing({ ...editing, descripcion: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Proveedor</label>
              <SupplierSelect
                value={editing.proveedor || ''}
                onChange={(val) => setEditing({ ...editing, proveedor: val })}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Costo Base USD
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editing.costoBaseUsd ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, costoBaseUsd: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">IVA %</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editing.iva ?? 21}
                  onChange={(e) => setEditing({ ...editing, iva: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Stock</label>
                <input
                  type="number"
                  min="0"
                  value={editing.stockTotal ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, stockTotal: parseInt(e.target.value, 10) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
