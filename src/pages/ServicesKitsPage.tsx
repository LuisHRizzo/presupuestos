import React, { useEffect, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { Kit, Product, ServiceItem } from '../types';

export function ServicesKitsPage() {
  const { isPrivileged } = useAuth();
  const [tab, setTab] = useState<'services' | 'kits'>('services');
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [kits, setKits] = useState<Kit[]>([]);

  // Modal servicio
  const [editingSrv, setEditingSrv] = useState<Partial<ServiceItem> | null>(null);

  // Modal kit
  const [editingKit, setEditingKit] = useState<{
    id?: number;
    nombre: string;
    descripcion: string;
    items: { productId?: number | null; serviceId?: number | null; label: string; cantidad: number }[];
  } | null>(null);
  const [kitProdQ, setKitProdQ] = useState('');
  const [kitProdResults, setKitProdResults] = useState<Product[]>([]);

  const loadAll = async () => {
    const [s, k] = await Promise.all([
      api.get<ServiceItem[]>('/api/services'),
      api.get<Kit[]>('/api/kits'),
    ]);
    setServices(s);
    setKits(k);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (kitProdQ.trim().length < 2) {
      setKitProdResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await api.get<Product[]>(
        `/api/products/search?q=${encodeURIComponent(kitProdQ.trim())}`
      );
      setKitProdResults(res);
    }, 250);
    return () => clearTimeout(t);
  }, [kitProdQ]);

  const saveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSrv) return;
    if (editingSrv.id) {
      await api.put(`/api/services/${editingSrv.id}`, editingSrv);
    } else {
      await api.post('/api/services', editingSrv);
    }
    setEditingSrv(null);
    loadAll();
  };

  const deleteService = async (id: number) => {
    if (!window.confirm('¿Desactivar servicio?')) return;
    await api.delete(`/api/services/${id}`);
    loadAll();
  };

  const saveKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKit) return;
    const payload = {
      nombre: editingKit.nombre,
      descripcion: editingKit.descripcion || null,
      items: editingKit.items.map(i => ({
        productId: i.productId ?? null,
        serviceId: i.serviceId ?? null,
        cantidad: i.cantidad,
      })),
    };
    if (editingKit.id) {
      await api.put(`/api/kits/${editingKit.id}`, payload);
    } else {
      await api.post('/api/kits', payload);
    }
    setEditingKit(null);
    loadAll();
  };

  const deleteKit = async (id: number) => {
    if (!window.confirm('¿Desactivar kit?')) return;
    await api.delete(`/api/kits/${id}`);
    loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Servicios y Kits</h1>
          <p className="text-sm text-slate-500">
            Catálogo de mano de obra IOTEC y paquetes estandarizados de carga rápida.
          </p>
        </div>

        {isPrivileged && (
          <button
            onClick={() => {
              if (tab === 'services') {
                setEditingSrv({
                  codigo: '',
                  descripcion: '',
                  tipo: 'INGENIERIA',
                  costoBaseUsd: 0,
                  iva: 21,
                  unidad: 'hora',
                });
              } else {
                setEditingKit({ nombre: '', descripcion: '', items: [] });
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white hover:bg-[#008ec4]"
          >
            <Plus className="h-4 w-4" />
            {tab === 'services' ? 'Nuevo Servicio' : 'Nuevo Kit'}
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('services')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold ${
            tab === 'services'
              ? 'border-[#00a3e0] text-[#112240]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Servicios ({services.length})
        </button>
        <button
          onClick={() => setTab('kits')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold ${
            tab === 'kits'
              ? 'border-[#00a3e0] text-[#112240]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Kits ({kits.length})
        </button>
      </div>

      {tab === 'services' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Descripción</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Unidad</th>
                {isPrivileged && <th className="px-4 py-3 text-right">Costo Base</th>}
                <th className="px-4 py-3 text-right">Ref. USD</th>
                {isPrivileged && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map(s => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#112240]">{s.codigo}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{s.descripcion}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{s.tipo}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{s.unidad}</td>
                  {isPrivileged && (
                    <td className="px-4 py-3 text-right text-xs text-purple-700">
                      {formatMoney(s.costoBaseUsd, 'USD')}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatMoney(s.precioReferenciaUsd, 'USD')}
                  </td>
                  {isPrivileged && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setEditingSrv(s)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => deleteService(s.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {kits.map(kit => (
            <div key={kit.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#112240]">{kit.nombre}</h3>
                  {kit.descripcion && <p className="text-xs text-slate-500">{kit.descripcion}</p>}
                </div>
                {isPrivileged && (
                  <div className="flex gap-1">
                    <button
                      onClick={() =>
                        setEditingKit({
                          id: kit.id,
                          nombre: kit.nombre,
                          descripcion: kit.descripcion || '',
                          items: kit.items.map(i => ({
                            productId: i.productId,
                            serviceId: i.serviceId,
                            label: i.product?.descripcion || i.service?.descripcion || 'Ítem',
                            cantidad: i.cantidad,
                          })),
                        })
                      }
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => deleteKit(kit.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                {kit.items.map(i => (
                  <li key={i.id} className="flex justify-between">
                    <span>
                      {i.cantidad}× {i.product?.descripcion || i.service?.descripcion}
                    </span>
                    <span className="font-medium">
                      {formatMoney(
                        (i.product?.precioReferenciaUsd ?? i.service?.precioReferenciaUsd ?? 0) *
                          i.cantidad,
                        'USD'
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm font-bold text-[#112240]">
                <span>Total Referencia:</span>
                <span>{formatMoney(kit.totalReferenciaUsd, 'USD')}</span>
              </div>
              {isPrivileged && kit.totalCostoUsd !== undefined && (
                <div className="text-right text-xs text-purple-700">
                  Costo real: {formatMoney(kit.totalCostoUsd, 'USD')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Servicio */}
      {editingSrv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveService} className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#112240]">
              {editingSrv.id ? 'Editar Servicio' : 'Nuevo Servicio'}
            </h3>
            <input
              type="text"
              required
              value={editingSrv.codigo || ''}
              onChange={e => setEditingSrv({ ...editingSrv, codigo: e.target.value })}
              placeholder="Código *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={editingSrv.descripcion || ''}
              onChange={e => setEditingSrv({ ...editingSrv, descripcion: e.target.value })}
              placeholder="Descripción *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingSrv.tipo || 'INGENIERIA'}
                onChange={e => setEditingSrv({ ...editingSrv, tipo: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="HORAS_SOPORTE">HORAS_SOPORTE</option>
                <option value="INGENIERIA">INGENIERIA</option>
                <option value="JORNADA_INSTALACION">JORNADA_INSTALACION</option>
              </select>
              <input
                type="text"
                required
                value={editingSrv.unidad || ''}
                onChange={e => setEditingSrv({ ...editingSrv, unidad: e.target.value })}
                placeholder="Unidad (hora, jornada)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min="0"
                step="0.01"
                value={editingSrv.costoBaseUsd ?? 0}
                onChange={e =>
                  setEditingSrv({ ...editingSrv, costoBaseUsd: parseFloat(e.target.value) || 0 })
                }
                placeholder="Costo Base USD"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                step="0.5"
                value={editingSrv.iva ?? 21}
                onChange={e => setEditingSrv({ ...editingSrv, iva: parseFloat(e.target.value) || 0 })}
                placeholder="IVA %"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSrv(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white">
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Kit */}
      {editingKit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={saveKit} className="w-full max-w-lg space-y-3 rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#112240]">
              {editingKit.id ? 'Editar Kit' : 'Nuevo Kit'}
            </h3>
            <input
              type="text"
              required
              value={editingKit.nombre}
              onChange={e => setEditingKit({ ...editingKit, nombre: e.target.value })}
              placeholder="Nombre del Kit *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={editingKit.descripcion}
              onChange={e => setEditingKit({ ...editingKit, descripcion: e.target.value })}
              placeholder="Descripción breve"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={kitProdQ}
                onChange={e => setKitProdQ(e.target.value)}
                placeholder="Buscar producto para agregar al kit..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
              />
              {kitProdResults.length > 0 && (
                <div className="absolute right-0 left-0 z-10 mt-1 max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow">
                  {kitProdResults.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setEditingKit({
                          ...editingKit,
                          items: [
                            ...editingKit.items,
                            { productId: p.id, label: `${p.codigo} - ${p.descripcion}`, cantidad: 1 },
                          ],
                        });
                        setKitProdQ('');
                        setKitProdResults([]);
                      }}
                      className="block w-full border-b border-slate-100 px-3 py-1.5 text-left text-xs hover:bg-sky-50"
                    >
                      {p.codigo} — {p.descripcion}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <select
              defaultValue=""
              onChange={e => {
                const srv = services.find(s => s.id === Number(e.target.value));
                if (srv) {
                  setEditingKit({
                    ...editingKit,
                    items: [
                      ...editingKit.items,
                      { serviceId: srv.id, label: srv.descripcion, cantidad: 1 },
                    ],
                  });
                }
                e.target.value = '';
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">+ Agregar servicio al kit...</option>
              {services.map(s => (
                <option key={s.id} value={s.id}>{s.descripcion}</option>
              ))}
            </select>

            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
              {editingKit.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">{it.label}</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="1"
                      value={it.cantidad}
                      onChange={e => {
                        const qty = Math.max(parseInt(e.target.value, 10) || 1, 1);
                        setEditingKit({
                          ...editingKit,
                          items: editingKit.items.map((x, i) => (i === idx ? { ...x, cantidad: qty } : x)),
                        });
                      }}
                      className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingKit({
                          ...editingKit,
                          items: editingKit.items.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-rose-500"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingKit(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white">
                Guardar Kit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
