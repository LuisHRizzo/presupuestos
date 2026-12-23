import React, { useEffect, useState } from 'react';
import { PackageCheck, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { DeliveryNote, ProjectDetail } from '../../types';

interface DeliveryNoteModalProps {
  open: boolean;
  project: ProjectDetail;
  deliveredByMaterialId: Record<number, number>;
  defaultDeliveredBy: string;
  onClose: () => void;
  onCreated: (note: DeliveryNote) => Promise<void>;
  onError: (msg: string) => void;
}

interface DraftDeliveryRow {
  materialId: number;
  qty: number;
  serialNumbers: string;
}

export function DeliveryNoteModal({
  open,
  project,
  deliveredByMaterialId,
  defaultDeliveredBy,
  onClose,
  onCreated,
  onError,
}: DeliveryNoteModalProps) {
  const [deliveryDate, setDeliveryDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [recipientName, setRecipientName] = useState('');
  const [recipientDni, setRecipientDni] = useState('');
  const [deliveredBy, setDeliveredBy] = useState(defaultDeliveredBy);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<Record<number, DraftDeliveryRow>>({});
  const [saving, setSaving] = useState(false);

  const pendingMaterials = project.materials
    .map((m) => {
      const delivered = Number(deliveredByMaterialId[m.id] || 0);
      const pending = Math.max(m.cantidad - delivered, 0);
      return { ...m, delivered, pending };
    })
    .filter((m) => m.pending > 0);

  useEffect(() => {
    if (!open) return;
    setDeliveryDate(new Date().toLocaleDateString('en-CA'));
    setRecipientName('');
    setRecipientDni('');
    setDeliveredBy(defaultDeliveredBy);
    setDeliveryAddress(project.client?.direccion || '');
    setNotes('');
    const init: Record<number, DraftDeliveryRow> = {};
    for (const m of project.materials) {
      const pending = Math.max(m.cantidad - Number(deliveredByMaterialId[m.id] || 0), 0);
      if (pending > 0) {
        init[m.id] = { materialId: m.id, qty: 0, serialNumbers: '' };
      }
    }
    setRows(init);
  }, [open, project, deliveredByMaterialId, defaultDeliveredBy]);

  if (!open) return null;

  const setAllPending = () => {
    const next: Record<number, DraftDeliveryRow> = {};
    for (const m of pendingMaterials) {
      next[m.id] = {
        materialId: m.id,
        qty: m.pending,
        serialNumbers: rows[m.id]?.serialNumbers || '',
      };
    }
    setRows(next);
  };

  const clearAll = () => {
    const next: Record<number, DraftDeliveryRow> = {};
    for (const m of pendingMaterials) {
      next[m.id] = {
        materialId: m.id,
        qty: 0,
        serialNumbers: rows[m.id]?.serialNumbers || '',
      };
    }
    setRows(next);
  };

  const selectedItems = Object.values(rows).filter((r) => r.qty > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedItems.length === 0) {
      onError('Indicá al menos un material con cantidad mayor a 0 para emitir el remito.');
      return;
    }
    setSaving(true);
    onError('');
    try {
      const created = await api.post<DeliveryNote>(`/api/projects/${project.id}/delivery-notes`, {
        deliveryDate,
        recipientName: recipientName.trim() || null,
        recipientDni: recipientDni.trim() || null,
        deliveredBy: deliveredBy.trim() || null,
        deliveryAddress: deliveryAddress.trim() || null,
        notes: notes.trim() || null,
        items: selectedItems.map((r) => ({
          projectMaterialId: r.materialId,
          quantityDelivered: r.qty,
          serialNumbers: r.serialNumbers.trim() || null,
        })),
      });
      await onCreated(created);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error generando remito de entrega');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-[#29A8DC]" />
            <h3 className="text-lg font-bold text-[#071A2B]">
              Nuevo Remito de Entrega — {project.code}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Fecha de entrega *
              </label>
              <input
                required
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Recibe (Nombre y Apellido)
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Ej. Juan Pérez"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                DNI Receptor
              </label>
              <input
                type="text"
                value={recipientDni}
                onChange={(e) => setRecipientDni(e.target.value)}
                placeholder="Opcional"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Entregado por (IOTEK)
              </label>
              <input
                type="text"
                value={deliveredBy}
                onChange={(e) => setDeliveredBy(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Domicilio de entrega / Obra
              </label>
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-[#0C3A5E]">
                Materiales con saldo pendiente ({pendingMaterials.length})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={setAllPending}
                  className="rounded-lg border border-[#29A8DC] bg-[#29A8DC]/10 px-2.5 py-1 text-xs font-semibold text-[#0C3A5E] hover:bg-[#29A8DC]/20"
                >
                  Entregar todo lo pendiente
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Material / Código</th>
                    <th className="px-3 py-2 text-center">Pendiente</th>
                    <th className="px-3 py-2 text-center">Entregar ahora</th>
                    <th className="px-3 py-2">N° Serie / Obs.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingMaterials.map((m) => {
                    const row = rows[m.id] || { materialId: m.id, qty: 0, serialNumbers: '' };
                    return (
                      <tr key={m.id} className={row.qty > 0 ? 'bg-sky-50/40' : 'bg-white'}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-[#071A2B]">{m.descripcion}</div>
                          <div className="font-mono text-[10px] text-slate-400">
                            {m.codigo || '-'} · Total: {m.cantidad} · Ya entregado: {m.delivered}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center font-semibold text-[#0C3A5E]">
                          {m.pending} {m.unidad || ''}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={m.pending}
                            value={row.qty}
                            onChange={(e) => {
                              const raw = Math.max(0, parseInt(e.target.value, 10) || 0);
                              const clamped = Math.min(raw, m.pending);
                              setRows((prev) => ({
                                ...prev,
                                [m.id]: { ...row, qty: clamped },
                              }));
                            }}
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-center font-semibold"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={row.serialNumbers}
                            onChange={(e) =>
                              setRows((prev) => ({
                                ...prev,
                                [m.id]: { ...row, serialNumbers: e.target.value },
                              }))
                            }
                            placeholder="Opcional"
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Observaciones del remito
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Entrega parcial Etapa 1 — Equipos probados en depósito..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-sm"
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              Ítems seleccionados: <strong>{selectedItems.length}</strong>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || selectedItems.length === 0}
                className="rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0C3A5E] disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar y Emitir Remito'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
