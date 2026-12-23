import { useState } from 'react';
import { CheckCircle2, FileText, Paperclip, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { openFinanceAttachment, uploadFinanceAttachment } from '../../lib/attachments';
import { INVOICE_STATUS_META, INVOICE_TYPE_META, formatDate, formatMoney } from '../../lib/format';
import type { ProjectInvoice } from '../../types';

interface FinanceInvoicesSectionProps {
  invoices: ProjectInvoice[];
  clientName: string;
  onEditInvoice: (inv: ProjectInvoice) => void;
  onOpenPayModal: (inv: ProjectInvoice) => void;
  onRequestDelete: (inv: ProjectInvoice) => void;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinanceInvoicesSection({
  invoices,
  clientName,
  onEditInvoice,
  onOpenPayModal,
  onRequestDelete,
  onReload,
  onError,
}: FinanceInvoicesSectionProps) {
  const [syncingInvId, setSyncingInvId] = useState<number | null>(null);
  const [uploadingInvId, setUploadingInvId] = useState<number | null>(null);

  const handleUploadAttachment = async (invId: number, file: File | null) => {
    if (!file) return;
    setUploadingInvId(invId);
    onError('');
    try {
      const updated = (await uploadFinanceAttachment('invoices', invId, file)) as {
        dolibarrDocWarning?: string;
      };
      if (updated?.dolibarrDocWarning) {
        onError(`Adjunto guardado, pero Dolibarr devolvió: ${updated.dolibarrDocWarning}`);
      }
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error subiendo comprobante');
    } finally {
      setUploadingInvId(null);
    }
  };

  const handleSyncDolibarr = async (invId: number) => {
    setSyncingInvId(invId);
    onError('');
    try {
      const res = await api.post<{ docError?: string | null; paymentError?: string | null }>(
        `/api/dolibarr/invoices/${invId}/push`,
        {},
      );
      const warnings = [
        res?.docError ? `falló la subida del adjunto: ${res.docError}` : '',
        res?.paymentError ? `no se pudo marcar como pagada: ${res.paymentError}` : '',
      ].filter(Boolean);
      if (warnings.length > 0) {
        onError(`Factura sincronizada, pero ${warnings.join(' · ')}`);
      }
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error enviando factura a Dolibarr');
    } finally {
      setSyncingInvId(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Tipo / N°</th>
              <th className="px-4 py-3">Dirección / Contraparte</th>
              <th className="px-4 py-3 text-right">Neto</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No hay comprobantes registrados.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const stMeta = INVOICE_STATUS_META[inv.status];
                return (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{formatDate(inv.issueDate)}</div>
                      {inv.dueDate && (
                        <div className="text-[11px] text-slate-400">
                          Vto: {formatDate(inv.dueDate)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#112240]">
                        {INVOICE_TYPE_META[inv.invoiceType].label}
                      </div>
                      <div className="font-mono text-xs text-slate-500">{inv.number}</div>
                      {inv.dolibarrId && (
                        <span className="mt-0.5 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Dolibarr #{inv.dolibarrId}
                          {inv.dolibarrDocSyncedAt ? ' · PDF OK' : ''}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          inv.direction === 'EMITIDA'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {inv.direction === 'EMITIDA' ? 'EMITIDA' : 'RECIBIDA'}
                      </span>
                      <div className="mt-0.5 text-slate-600">
                        {inv.supplier?.nombre ||
                          inv.counterpartyName ||
                          (inv.direction === 'EMITIDA' ? clientName : '-')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600">
                      {formatMoney(inv.netAmount, inv.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#112240]">
                      {formatMoney(inv.totalAmount, inv.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stMeta.badgeClass}`}
                      >
                        {stMeta.label}
                      </span>
                      {inv.paidAt && (
                        <div className="mt-0.5 text-[10px] text-slate-400">
                          {formatDate(inv.paidAt)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {inv.attachmentName && (
                          <button
                            type="button"
                            onClick={() => openFinanceAttachment('invoices', inv.id)}
                            title={`Ver ${inv.attachmentName}`}
                            className="rounded p-1.5 text-[#29A8DC] hover:bg-sky-50"
                          >
                            <FileText className="h-4 w-4" />
                          </button>
                        )}
                        <label
                          title={
                            inv.attachmentName
                              ? 'Reemplazar comprobante'
                              : 'Subir comprobante PDF/imagen'
                          }
                          className={`cursor-pointer rounded p-1.5 text-slate-500 hover:bg-slate-100 ${
                            uploadingInvId === inv.id ? 'opacity-50' : ''
                          }`}
                        >
                          <Paperclip className="h-4 w-4" />
                          <input
                            type="file"
                            accept=".pdf,image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploadingInvId === inv.id}
                            onChange={(e) => {
                              handleUploadAttachment(inv.id, e.target.files?.[0] || null);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {inv.status !== 'ANULADA' && !inv.dolibarrDocSyncedAt && (
                          <button
                            type="button"
                            onClick={() => onEditInvoice(inv)}
                            title="Editar factura"
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#112240]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {inv.status !== 'ANULADA' && (
                          <button
                            type="button"
                            disabled={syncingInvId === inv.id}
                            onClick={() => handleSyncDolibarr(inv.id)}
                            title={inv.dolibarrId ? 'Actualizar en Dolibarr' : 'Enviar a Dolibarr'}
                            className="rounded p-1.5 text-slate-500 hover:bg-sky-50 hover:text-[#29A8DC] disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-4 w-4 ${syncingInvId === inv.id ? 'animate-spin' : ''}`}
                            />
                          </button>
                        )}
                        {inv.status !== 'PAGADA' && inv.status !== 'ANULADA' && (
                          <button
                            type="button"
                            onClick={() => onOpenPayModal(inv)}
                            title={inv.direction === 'EMITIDA' ? 'Marcar cobrada' : 'Marcar pagada'}
                            className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRequestDelete(inv)}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
