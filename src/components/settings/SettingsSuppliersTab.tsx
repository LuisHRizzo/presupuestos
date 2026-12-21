import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import type { Supplier } from '../../types';

interface SettingsSuppliersTabProps {
  onActiveCountChange?: (count: number) => void;
}

export function SettingsSuppliersTab({ onActiveCountChange }: SettingsSuppliersTabProps) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierModal, setSupplierModal] = useState<Partial<Supplier> | null>(null);
  const [supplierError, setSupplierError] = useState('');

  const loadSuppliers = useCallback(async () => {
    const res = await api.get<Supplier[]>('/api/suppliers?includeInactive=true');
    setSuppliers(res);
    onActiveCountChange?.(res.filter((s) => s.activo).length);
  }, [onActiveCountChange]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierModal) return;
    setSupplierError('');
    try {
      if (supplierModal.id) {
        await api.patch(`/api/suppliers/${supplierModal.id}`, supplierModal);
      } else {
        await api.post('/api/suppliers', supplierModal);
      }
      setSupplierModal(null);
      loadSuppliers();
    } catch (err) {
      setSupplierError(err instanceof Error ? err.message : 'Error guardando proveedor');
    }
  };

  const handleDeleteSupplier = async (s: Supplier) => {
    if (!window.confirm(`¿Desactivar proveedor "${s.nombre}"?`)) return;
    await api.delete(`/api/suppliers/${s.id}`);
    loadSuppliers();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() =>
            setSupplierModal({
              nombre: '',
              contacto: '',
              telefono: '',
              email: '',
              notas: '',
              activo: true,
            })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Nuevo Proveedor
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Proveedor</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3 text-center">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-semibold text-[#071A2B]">{s.nombre}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div>{s.contacto || '-'}</div>
                  <div>{s.email || s.telefono || ''}</div>
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                      s.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {s.activo ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setSupplierModal(s)}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  {s.activo && (
                    <button
                      onClick={() => handleDeleteSupplier(s)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {supplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveSupplier}
            className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#071A2B]">
              {supplierModal.id ? 'Editar Proveedor' : 'Nuevo Proveedor'}
            </h3>
            {supplierError && <div className="text-xs text-rose-600">{supplierError}</div>}
            <input
              type="text"
              required
              value={supplierModal.nombre || ''}
              onChange={(e) => setSupplierModal({ ...supplierModal, nombre: e.target.value })}
              placeholder="Nombre del Proveedor *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={supplierModal.contacto || ''}
              onChange={(e) => setSupplierModal({ ...supplierModal, contacto: e.target.value })}
              placeholder="Persona de contacto"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={supplierModal.telefono || ''}
                onChange={(e) => setSupplierModal({ ...supplierModal, telefono: e.target.value })}
                placeholder="Teléfono"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={supplierModal.email || ''}
                onChange={(e) => setSupplierModal({ ...supplierModal, email: e.target.value })}
                placeholder="Email"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={supplierModal.notas || ''}
              onChange={(e) => setSupplierModal({ ...supplierModal, notas: e.target.value })}
              placeholder="Notas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSupplierModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
