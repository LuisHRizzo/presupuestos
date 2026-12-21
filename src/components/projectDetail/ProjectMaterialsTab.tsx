import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { MATERIAL_STATUS_META } from '../../lib/format';
import type { MaterialStatus, ProjectDetail, Supplier } from '../../types';

interface ProjectMaterialsTabProps {
  project: ProjectDetail;
  suppliers: Supplier[];
  isPrivileged: boolean;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function ProjectMaterialsTab({
  project,
  suppliers,
  isPrivileged,
  onReload,
  onError,
}: ProjectMaterialsTabProps) {
  const [matDesc, setMatDesc] = useState('');
  const [matCode, setMatCode] = useState('');
  const [matQty, setMatQty] = useState('1');
  const [matSupplierId, setMatSupplierId] = useState<number | ''>('');

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matDesc.trim()) return;
    try {
      await api.post(`/api/projects/${project.id}/materials`, {
        codigo: matCode.trim() || null,
        descripcion: matDesc.trim(),
        cantidad: Number(matQty) || 1,
        supplierId: matSupplierId || null,
      });
      setMatDesc('');
      setMatCode('');
      setMatQty('1');
      setMatSupplierId('');
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error agregando material');
    }
  };

  const handleMaterialPatch = async (materialId: number, patch: Record<string, unknown>) => {
    try {
      await api.patch(`/api/materials/${materialId}`, patch);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando material');
    }
  };

  const handleDeleteMaterial = async (materialId: number) => {
    try {
      await api.delete(`/api/materials/${materialId}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando material');
    }
  };

  return (
    <div className="space-y-4">
      {isPrivileged && (
        <form
          onSubmit={handleAddMaterial}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
        >
          <input
            type="text"
            value={matCode}
            onChange={(e) => setMatCode(e.target.value)}
            placeholder="Código"
            className="w-28 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          />
          <input
            required
            type="text"
            value={matDesc}
            onChange={(e) => setMatDesc(e.target.value)}
            placeholder="Descripción del equipo / material..."
            className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          />
          <input
            type="number"
            min="1"
            value={matQty}
            onChange={(e) => setMatQty(e.target.value)}
            className="w-20 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          />
          <select
            value={matSupplierId}
            onChange={(e) => setMatSupplierId(e.target.value ? Number(e.target.value) : '')}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
          >
            <option value="">Proveedor (opcional)</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Material / Equipo</th>
                <th className="px-4 py-3 text-center">Cant.</th>
                <th className="px-4 py-3">Proveedor</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.materials.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Sin materiales cargados.
                  </td>
                </tr>
              ) : (
                project.materials.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {m.codigo || '-'}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#112240]">{m.descripcion}</td>
                    <td className="px-4 py-3 text-center">
                      {m.cantidad} {m.unidad || ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {isPrivileged ? (
                        <select
                          value={m.supplierId ?? ''}
                          onChange={(e) =>
                            handleMaterialPatch(m.id, {
                              supplierId: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="rounded border border-slate-200 px-2 py-1 text-xs"
                        >
                          <option value="">Sin proveedor</option>
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nombre}
                            </option>
                          ))}
                        </select>
                      ) : (
                        m.supplier?.nombre || '-'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={m.status}
                        onChange={(e) =>
                          handleMaterialPatch(m.id, {
                            status: e.target.value as MaterialStatus,
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold"
                      >
                        {Object.entries(MATERIAL_STATUS_META).map(([key, meta]) => (
                          <option key={key} value={key}>
                            {meta.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isPrivileged && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(m.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
