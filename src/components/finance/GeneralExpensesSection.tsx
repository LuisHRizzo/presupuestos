import { useMemo, useState } from 'react';
import { CheckCircle2, FileText, Paperclip, RefreshCw, Trash2, UserCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { openFinanceAttachment, uploadFinanceAttachment } from '../../lib/attachments';
import {
  EXPENSE_CATEGORY_META,
  INVOICE_STATUS_META,
  formatDate,
  formatMoney,
} from '../../lib/format';
import type { ProjectExpense, ProjectInvoice } from '../../types';

interface GeneralExpensesSectionProps {
  invoices: ProjectInvoice[];
  expenses: ProjectExpense[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onQuickMarkPaid: (invoiceId: number) => Promise<void>;
}

export function GeneralExpensesSection({
  invoices,
  expenses,
  onReload,
  onError,
  onQuickMarkPaid,
}: GeneralExpensesSectionProps) {
  const [userFilter, setUserFilter] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const users = useMemo(() => {
    const map = new Map<number, string>();
    for (const inv of invoices) {
      if (inv.assignedUser) map.set(inv.assignedUser.id, inv.assignedUser.nombre);
    }
    for (const exp of expenses) {
      if (exp.assignedUser) map.set(exp.assignedUser.id, exp.assignedUser.nombre);
    }
    return Array.from(map.entries()).map(([id, nombre]) => ({ id, nombre }));
  }, [invoices, expenses]);

  const filteredInvoices = useMemo(
    () =>
      userFilter ? invoices.filter((i) => String(i.assignedUserId ?? '') === userFilter) : invoices,
    [invoices, userFilter],
  );

  const filteredExpenses = useMemo(
    () =>
      userFilter ? expenses.filter((e) => String(e.assignedUserId ?? '') === userFilter) : expenses,
    [expenses, userFilter],
  );

  const handleUpload = async (kind: 'invoices' | 'expenses', id: number) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      setBusyId(`${kind}-${id}`);
      try {
        await uploadFinanceAttachment(kind, id, file);
        await onReload();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Error subiendo comprobante');
      } finally {
        setBusyId(null);
      }
    };
    input.click();
  };

  const handlePushDolibarr = async (invoiceId: number) => {
    setBusyId(`doli-${invoiceId}`);
    onError('');
    try {
      await api.post(`/api/dolibarr/invoices/${invoiceId}/push`, {});
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error enviando factura a Dolibarr');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteInvoice = async (inv: ProjectInvoice) => {
    const reason = window.prompt(`Motivo para enviar a papelera la factura ${inv.number}:`);
    if (!reason || reason.trim().length < 3) return;
    setBusyId(`del-inv-${inv.id}`);
    try {
      await api.delete(`/api/invoices/${inv.id}`, { justification: reason.trim() });
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando factura');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteExpense = async (exp: ProjectExpense) => {
    if (!window.confirm(`¿Eliminar el gasto "${exp.description}"?`)) return;
    setBusyId(`del-exp-${exp.id}`);
    try {
      await api.delete(`/api/expenses/${exp.id}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando gasto');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-[#112240]">Gastos Generales (sin proyecto)</h2>
          <p className="text-xs text-slate-500">
            Facturas y gastos operativos asignados a un responsable. Se exportan manualmente a
            Dolibarr.
          </p>
        </div>
        <select
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
        >
          <option value="">Todos los usuarios ({users.length})</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>
              {u.nombre}
            </option>
          ))}
        </select>
      </div>

      {/* Facturas de Gastos Generales */}
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Facturas ({filteredInvoices.length})
        </h3>
        {filteredInvoices.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
            Sin facturas de gastos generales cargadas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Comprobante</th>
                  <th className="px-3 py-2">Proveedor</th>
                  <th className="px-3 py-2">Asignado a</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => {
                  const stMeta = INVOICE_STATUS_META[inv.status] || INVOICE_STATUS_META.PENDIENTE;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(inv.issueDate)}</td>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[#112240]">{inv.number}</div>
                        {inv.dolibarrId && (
                          <span className="text-[10px] font-medium text-emerald-700">
                            Dolibarr #{inv.dolibarrId}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {inv.supplier?.nombre || inv.counterpartyName || '—'}
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1 font-medium text-[#0C3A5E]">
                          <UserCheck className="h-3 w-3 text-[#29A8DC]" />
                          {inv.assignedUser?.nombre || 'Sin asignar'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-bold">
                        {formatMoney(inv.totalAmount, inv.currency)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {inv.attachmentName ? (
                            <button
                              type="button"
                              onClick={() => openFinanceAttachment('invoices', inv.id)}
                              title="Ver comprobante"
                              className="rounded p-1 text-sky-600 hover:bg-sky-50"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={busyId === `invoices-${inv.id}`}
                            onClick={() => handleUpload('invoices', inv.id)}
                            title="Subir comprobante PDF/imagen"
                            className="rounded p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `doli-${inv.id}`}
                            onClick={() => handlePushDolibarr(inv.id)}
                            title="Enviar / sincronizar con Dolibarr"
                            className="rounded p-1 text-indigo-600 hover:bg-indigo-50"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${busyId === `doli-${inv.id}` ? 'animate-spin' : ''}`}
                            />
                          </button>
                          {inv.status !== 'PAGADA' && (
                            <button
                              type="button"
                              onClick={() => onQuickMarkPaid(inv.id)}
                              title="Marcar pagada hoy"
                              className="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteInvoice(inv)}
                            title="Enviar a papelera"
                            className="rounded p-1 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      {/* Gastos Informales Generales */}
      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Gastos sin factura ({filteredExpenses.length})
        </h3>
        {filteredExpenses.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
            Sin gastos informales generales cargados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Categoría</th>
                  <th className="px-3 py-2">Descripción</th>
                  <th className="px-3 py-2">Asignado a</th>
                  <th className="px-3 py-2 text-right">Monto</th>
                  <th className="px-3 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(exp.date)}</td>
                    <td className="px-3 py-2">
                      {EXPENSE_CATEGORY_META[exp.category]?.label || exp.category}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#112240]">{exp.description}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1 font-medium text-[#0C3A5E]">
                        <UserCheck className="h-3 w-3 text-[#29A8DC]" />
                        {exp.assignedUser?.nombre || 'Sin asignar'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-bold">
                      {formatMoney(exp.amount, exp.currency)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {exp.attachmentName ? (
                          <button
                            type="button"
                            onClick={() => openFinanceAttachment('expenses', exp.id)}
                            title="Ver comprobante"
                            className="rounded p-1 text-sky-600 hover:bg-sky-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleUpload('expenses', exp.id)}
                          title="Subir ticket / comprobante"
                          className="rounded p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          title="Eliminar gasto"
                          className="rounded p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
