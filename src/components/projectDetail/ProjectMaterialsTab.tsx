import React, { useCallback, useEffect, useState } from 'react';
import { Download, PackageCheck, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { MATERIAL_STATUS_META } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { DeliveryNoteModal } from './DeliveryNoteModal';
import { ProjectDeliveryNotesList } from './ProjectDeliveryNotesList';
import type {
  DeliveryNote,
  MaterialStatus,
  ProjectDeliveryNotesResponse,
  ProjectDetail,
  Supplier,
} from '../../types';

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
  const { user } = useAuth();
  const [matDesc, setMatDesc] = useState('');
  const [matCode, setMatCode] = useState('');
  const [matQty, setMatQty] = useState('1');
  const [matSupplierId, setMatSupplierId] = useState<number | ''>('');
  const [deliveryNotes, setDeliveryNotes] = useState<DeliveryNote[]>([]);
  const [deliveredByMaterialId, setDeliveredByMaterialId] = useState<Record<number, number>>({});
  const [showRemitoModal, setShowRemitoModal] = useState(false);
  const [syncingQuote, setSyncingQuote] = useState(false);

  const loadDeliveryNotes = useCallback(async () => {
    try {
      const res = await api.get<ProjectDeliveryNotesResponse>(
        `/api/projects/${project.id}/delivery-notes`,
      );
      setDeliveryNotes(res.items || []);
      setDeliveredByMaterialId(res.deliveredByMaterialId || {});
    } catch {
      // Mantiene lista vacía si aún no hay permisos o falla transitoriamente
    }
  }, [project.id]);

  useEffect(() => {
    loadDeliveryNotes();
  }, [loadDeliveryNotes]);

  const reloadAll = async () => {
    await Promise.all([onReload(), loadDeliveryNotes()]);
  };

  const hasPendingMaterials = project.materials.some(
    (m) => m.cantidad - Number(deliveredByMaterialId[m.id] || 0) > 0,
  );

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

  const handleSyncFromQuote = async () => {
    if (!project.quoteId) return;
    setSyncingQuote(true);
    try {
      await api.post(`/api/projects/${project.id}/link-quote`, {
        quoteId: project.quoteId,
        importMaterials: true,
        createDefaultPhases: false,
        updateBudget: false,
      });
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error trayendo ítems del presupuesto');
    } finally {
      setSyncingQuote(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500">
          Registrá materiales del proyecto y emití remitos de entrega totales o parciales por fecha.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isPrivileged && project.quoteId && (
            <button
              type="button"
              disabled={syncingQuote}
              onClick={handleSyncFromQuote}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#29A8DC] bg-white px-3 py-2 text-xs font-semibold text-[#0C3A5E] hover:bg-sky-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[#29A8DC]" />
              {syncingQuote ? 'Trayendo...' : 'Traer ítems del presupuesto'}
            </button>
          )}
          <button
            type="button"
            disabled={!hasPendingMaterials}
            onClick={() => setShowRemitoModal(true)}
            title={
              hasPendingMaterials
                ? 'Armar nuevo remito de entrega'
                : 'No hay materiales con saldo pendiente para entregar'
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#071A2B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0C3A5E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PackageCheck className="h-4 w-4 text-[#29A8DC]" />
            Nuevo Remito
          </button>
        </div>
      </div>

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
                <th className="px-4 py-3 text-center">Entregado / Pend.</th>
                <th className="px-4 py-3">Proveedor</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.materials.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Sin materiales cargados.
                  </td>
                </tr>
              ) : (
                project.materials.map((m) => {
                  const delivered = Number(deliveredByMaterialId[m.id] || 0);
                  const pending = Math.max(m.cantidad - delivered, 0);
                  return (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {m.codigo || '-'}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#112240]">{m.descripcion}</td>
                      <td className="px-4 py-3 text-center">
                        {m.cantidad} {m.unidad || ''}
                      </td>
                      <td className="px-4 py-3 text-center text-xs">
                        <span className="font-semibold text-emerald-700">{delivered}</span>
                        <span className="mx-1 text-slate-300">/</span>
                        <span
                          className={
                            pending > 0 ? 'font-semibold text-[#0C3A5E]' : 'text-slate-400'
                          }
                        >
                          {pending}
                        </span>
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProjectDeliveryNotesList
        projectId={project.id}
        notes={deliveryNotes}
        isPrivileged={isPrivileged}
        onReload={reloadAll}
        onError={onError}
      />

      <DeliveryNoteModal
        open={showRemitoModal}
        project={project}
        deliveredByMaterialId={deliveredByMaterialId}
        defaultDeliveredBy={user?.nombre || ''}
        onClose={() => setShowRemitoModal(false)}
        onCreated={async () => {
          await reloadAll();
        }}
        onError={onError}
      />
    </div>
  );
}
