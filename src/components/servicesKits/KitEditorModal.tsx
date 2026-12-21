import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import type { Product, ServiceItem } from '../../types';

export interface EditingKitState {
  id?: number;
  nombre: string;
  descripcion: string;
  items: {
    productId?: number | null;
    serviceId?: number | null;
    label: string;
    cantidad: number;
  }[];
}

interface KitEditorModalProps {
  editingKit: EditingKitState | null;
  services: ServiceItem[];
  onChange: (next: EditingKitState) => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function KitEditorModal({
  editingKit,
  services,
  onChange,
  onClose,
  onSaved,
}: KitEditorModalProps) {
  const [kitProdQ, setKitProdQ] = useState('');
  const [kitProdResults, setKitProdResults] = useState<Product[]>([]);

  useEffect(() => {
    setKitProdQ('');
    setKitProdResults([]);
  }, [editingKit?.id]);

  useEffect(() => {
    if (kitProdQ.trim().length < 2) {
      setKitProdResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await api.get<Product[]>(
        `/api/products/search?q=${encodeURIComponent(kitProdQ.trim())}`,
      );
      setKitProdResults(res);
    }, 250);
    return () => clearTimeout(t);
  }, [kitProdQ]);

  if (!editingKit) return null;

  const saveKit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      nombre: editingKit.nombre,
      descripcion: editingKit.descripcion || null,
      items: editingKit.items.map((i) => ({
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
    onClose();
    await onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={saveKit}
        className="w-full max-w-lg space-y-3 rounded-xl bg-white p-6 shadow-xl"
      >
        <h3 className="text-lg font-bold text-[#112240]">
          {editingKit.id ? 'Editar Kit' : 'Nuevo Kit'}
        </h3>
        <input
          type="text"
          required
          value={editingKit.nombre}
          onChange={(e) => onChange({ ...editingKit, nombre: e.target.value })}
          placeholder="Nombre del Kit *"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={editingKit.descripcion}
          onChange={(e) => onChange({ ...editingKit, descripcion: e.target.value })}
          placeholder="Descripción breve"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={kitProdQ}
            onChange={(e) => setKitProdQ(e.target.value)}
            placeholder="Buscar producto para agregar al kit..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
          />
          {kitProdResults.length > 0 && (
            <div className="absolute right-0 left-0 z-10 mt-1 max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow">
              {kitProdResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange({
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
          onChange={(e) => {
            const srv = services.find((s) => s.id === Number(e.target.value));
            if (srv) {
              onChange({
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
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.descripcion}
            </option>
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
                  onChange={(e) => {
                    const qty = Math.max(parseInt(e.target.value, 10) || 1, 1);
                    onChange({
                      ...editingKit,
                      items: editingKit.items.map((x, i) =>
                        i === idx ? { ...x, cantidad: qty } : x,
                      ),
                    });
                  }}
                  className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
                />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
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
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white"
          >
            Guardar Kit
          </button>
        </div>
      </form>
    </div>
  );
}
