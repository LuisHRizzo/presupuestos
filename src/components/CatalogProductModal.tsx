import React from 'react';
import { SupplierSelect } from './SupplierSelect';
import type { Product } from '../types';

interface CatalogProductModalProps {
  editing: Partial<Product>;
  saving: boolean;
  onChange: (next: Partial<Product>) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CatalogProductModal({
  editing,
  saving,
  onChange,
  onClose,
  onSubmit,
}: CatalogProductModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={onSubmit}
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
              onChange={(e) => onChange({ ...editing, codigo: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Marca</label>
            <input
              type="text"
              value={editing.marca || ''}
              onChange={(e) => onChange({ ...editing, marca: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Descripción *</label>
          <input
            type="text"
            required
            value={editing.descripcion || ''}
            onChange={(e) => onChange({ ...editing, descripcion: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Proveedor</label>
          <SupplierSelect
            value={editing.proveedor || ''}
            onChange={(val) => onChange({ ...editing, proveedor: val })}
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
                onChange({ ...editing, costoBaseUsd: parseFloat(e.target.value) || 0 })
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
              onChange={(e) => onChange({ ...editing, iva: parseFloat(e.target.value) || 0 })}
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
                onChange({ ...editing, stockTotal: parseInt(e.target.value, 10) || 0 })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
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
            disabled={saving}
            className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
