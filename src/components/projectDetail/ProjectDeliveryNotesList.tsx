import { useState } from 'react';
import { Ban, ExternalLink, FileCheck2, Paperclip, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { openDeliveryNoteAttachment, uploadDeliveryNoteAttachment } from '../../lib/attachments';
import { formatDate } from '../../lib/format';
import type { DeliveryNote, DeliveryNoteStatus } from '../../types';

interface ProjectDeliveryNotesListProps {
  projectId: number;
  notes: DeliveryNote[];
  isPrivileged: boolean;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

const STATUS_META: Record<DeliveryNoteStatus, { label: string; badgeClass: string }> = {
  EMITIDO: { label: 'Emitido', badgeClass: 'border-sky-200 bg-sky-50 text-[#0C3A5E]' },
  FIRMADO: { label: 'Firmado', badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  ANULADO: { label: 'Anulado', badgeClass: 'border-rose-200 bg-rose-50 text-rose-700' },
};

export function ProjectDeliveryNotesList({
  projectId,
  notes,
  isPrivileged,
  onReload,
  onError,
}: ProjectDeliveryNotesListProps) {
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const handleUploadSigned = async (noteId: number, file: File | null) => {
    if (!file) return;
    setUploadingId(noteId);
    onError('');
    try {
      const res = (await uploadDeliveryNoteAttachment(noteId, file)) as {
        dolibarrDocWarning?: string;
      };
      if (res?.dolibarrDocWarning) {
        onError(`Copia firmada guardada, pero Dolibarr devolvió: ${res.dolibarrDocWarning}`);
      }
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error subiendo copia firmada');
    } finally {
      setUploadingId(null);
    }
  };

  const handleSyncDolibarr = async (noteId: number) => {
    setSyncingId(noteId);
    onError('');
    try {
      await api.post(`/api/delivery-notes/${noteId}/sync-dolibarr`, {});
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error sincronizando remito con Dolibarr');
    } finally {
      setSyncingId(null);
    }
  };

  const handleCancel = async (note: DeliveryNote) => {
    const reason = window.prompt(`Motivo de anulación del remito ${note.numero} (opcional):`);
    if (reason === null) return;
    setCancellingId(note.id);
    onError('');
    try {
      await api.patch(`/api/delivery-notes/${note.id}/cancel`, {
        reason: reason.trim() || null,
      });
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error anulando remito');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0C3A5E]">
          Remitos de Entrega Guardados ({notes.length})
        </h3>
      </div>

      {notes.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-slate-400">
          Todavía no se emitieron remitos de entrega para este proyecto.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">N° Remito</th>
                <th className="px-4 py-2.5">Fecha Entrega</th>
                <th className="px-4 py-2.5">Receptor / Destino</th>
                <th className="px-4 py-2.5 text-center">Ítems / Unidades</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notes.map((n) => {
                const totalUnits = n.items.reduce((acc, i) => acc + i.quantityDelivered, 0);
                const meta = STATUS_META[n.status];
                return (
                  <tr key={n.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-[#071A2B]">{n.numero}</span>
                        {n.dolibarrDocSyncedAt && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Dolibarr OK
                          </span>
                        )}
                      </div>
                      {n.createdBy && (
                        <div className="text-[10px] text-slate-400">Por {n.createdBy.nombre}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{formatDate(n.deliveryDate)}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">
                        {n.recipientName || 'Sin receptor especificado'}
                      </div>
                      {n.deliveryAddress && (
                        <div className="text-[11px] text-slate-400">{n.deliveryAddress}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-[#0C3A5E]">
                      {n.items.length} ítems ({totalUnits} u.)
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={`/projects/${projectId}/remitos/${n.id}`}
                          target="_blank"
                          rel="noreferrer"
                          title="Ver / Imprimir Remito PDF (A4)"
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#0C3A5E] hover:bg-sky-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5 text-[#29A8DC]" />
                          PDF
                        </a>
                        {n.signedAttachmentName && (
                          <button
                            type="button"
                            onClick={() => openDeliveryNoteAttachment(n.id)}
                            title={`Ver firmado: ${n.signedAttachmentName}`}
                            className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"
                          >
                            <FileCheck2 className="h-4 w-4" />
                          </button>
                        )}
                        {n.signedAttachmentName && n.status !== 'ANULADO' && (
                          <button
                            type="button"
                            disabled={syncingId === n.id}
                            onClick={() => handleSyncDolibarr(n.id)}
                            title="Sincronizar remito firmado con Dolibarr"
                            className="rounded p-1.5 text-slate-500 hover:bg-sky-50 hover:text-[#29A8DC] disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-4 w-4 ${syncingId === n.id ? 'animate-spin' : ''}`}
                            />
                          </button>
                        )}
                        {n.status !== 'ANULADO' && (
                          <label
                            title={
                              n.signedAttachmentName
                                ? 'Reemplazar remito firmado'
                                : 'Subir remito firmado (PDF/imagen)'
                            }
                            className={`cursor-pointer rounded p-1.5 text-slate-500 hover:bg-slate-100 ${
                              uploadingId === n.id ? 'opacity-50' : ''
                            }`}
                          >
                            <Paperclip className="h-4 w-4" />
                            <input
                              type="file"
                              accept=".pdf,image/jpeg,image/png,image/webp"
                              className="hidden"
                              disabled={uploadingId === n.id}
                              onChange={(e) => {
                                handleUploadSigned(n.id, e.target.files?.[0] || null);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        )}
                        {isPrivileged && n.status !== 'ANULADO' && (
                          <button
                            type="button"
                            disabled={cancellingId === n.id}
                            onClick={() => handleCancel(n)}
                            title="Anular remito"
                            className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
