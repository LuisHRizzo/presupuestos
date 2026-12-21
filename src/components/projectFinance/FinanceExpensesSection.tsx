import React, { useEffect, useState } from 'react';
import { FileText, Paperclip, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { openFinanceAttachment, uploadFinanceAttachment } from '../../lib/attachments';
import { EXPENSE_CATEGORY_META, formatDate, formatMoney } from '../../lib/format';
import type { Currency, ExpenseCategory, ProjectExpense, Supplier } from '../../types';

interface FinanceExpensesSectionProps {
  projectId: number;
  expenses: ProjectExpense[];
  suppliers: Supplier[];
  defaultUsdRate: number;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
}

export function FinanceExpensesSection({
  projectId,
  expenses,
  suppliers,
  defaultUsdRate,
  onReload,
  onError,
}: FinanceExpensesSectionProps) {
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('VIATICOS');
  const [expDesc, setExpDesc] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCurrency, setExpCurrency] = useState<Currency>('ARS');
  const [expRate, setExpRate] = useState(String(defaultUsdRate || 1200));
  const [expAmount, setExpAmount] = useState('');
  const [expSupplierId, setExpSupplierId] = useState<number | ''>('');
  const [expFile, setExpFile] = useState<File | null>(null);
  const [uploadingExpId, setUploadingExpId] = useState<number | null>(null);
  const [savingExp, setSavingExp] = useState(false);

  useEffect(() => {
    setExpRate(String(defaultUsdRate || 1200));
  }, [defaultUsdRate]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim() || !expAmount) return;
    setSavingExp(true);
    try {
      const created = await api.post<ProjectExpense>(`/api/projects/${projectId}/expenses`, {
        category: expCategory,
        description: expDesc.trim(),
        date: expDate || undefined,
        currency: expCurrency,
        exchangeRate: Number(expRate) || 1200,
        amount: Number(expAmount),
        supplierId: expSupplierId || null,
      });
      if (expFile) {
        await uploadFinanceAttachment('expenses', created.id, expFile);
      }
      setExpDesc('');
      setExpAmount('');
      setExpSupplierId('');
      setExpFile(null);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error registrando gasto');
    } finally {
      setSavingExp(false);
    }
  };

  const handleUploadExpenseAttachment = async (expenseId: number, file: File | null) => {
    if (!file) return;
    setUploadingExpId(expenseId);
    onError('');
    try {
      await uploadFinanceAttachment('expenses', expenseId, file);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error subiendo comprobante');
    } finally {
      setUploadingExpId(null);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    try {
      await api.delete(`/api/expenses/${id}`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando gasto');
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCreateExpense}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
      >
        <select
          value={expCategory}
          onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        >
          {Object.entries(EXPENSE_CATEGORY_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </select>
        <select
          value={expSupplierId}
          onChange={(e) => setExpSupplierId(e.target.value ? Number(e.target.value) : '')}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        >
          <option value="">Proveedor (opcional)</option>
          {suppliers
            .filter((s) => s.activo)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
        </select>
        <input
          required
          type="text"
          value={expDesc}
          onChange={(e) => setExpDesc(e.target.value)}
          placeholder="Descripción del gasto sin factura..."
          className="min-w-[200px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        />
        <input
          type="date"
          value={expDate}
          onChange={(e) => setExpDate(e.target.value)}
          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        />
        <select
          value={expCurrency}
          onChange={(e) => setExpCurrency(e.target.value as Currency)}
          className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
        >
          <option value="ARS">ARS</option>
          <option value="USD">USD</option>
        </select>
        <input
          required
          type="number"
          min="0.01"
          step="0.01"
          value={expAmount}
          onChange={(e) => setExpAmount(e.target.value)}
          placeholder="Monto"
          className="w-28 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
        />
        <label
          title={expFile ? expFile.name : 'Adjuntar comprobante PDF/imagen'}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
        >
          <Paperclip className="h-3.5 w-3.5 text-[#29A8DC]" />
          {expFile ? expFile.name.slice(0, 14) : 'PDF'}
          <input
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => setExpFile(e.target.files?.[0] || null)}
          />
        </label>
        <button
          type="submit"
          disabled={savingExp}
          className="inline-flex items-center gap-1 rounded-lg bg-[#29A8DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2295c4]"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Descripción</th>
              <th className="px-4 py-3 text-right">Monto</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {expenses.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Sin gastos extras registrados.
                </td>
              </tr>
            ) : (
              expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="px-4 py-3 text-xs text-slate-600">{formatDate(exp.date)}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">
                    {EXPENSE_CATEGORY_META[exp.category].label}
                  </td>
                  <td className="px-4 py-3 text-sm text-[#112240]">
                    <div>{exp.description}</div>
                    {exp.supplier?.nombre && (
                      <div className="text-[11px] font-medium text-slate-500">
                        Proveedor: {exp.supplier.nombre}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-amber-700">
                    {formatMoney(exp.amount, exp.currency)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      {exp.attachmentName && (
                        <button
                          type="button"
                          onClick={() => openFinanceAttachment('expenses', exp.id)}
                          title={`Ver ${exp.attachmentName}`}
                          className="rounded p-1 text-[#29A8DC] hover:bg-sky-50"
                        >
                          <FileText className="h-4 w-4" />
                        </button>
                      )}
                      <label
                        title={exp.attachmentName ? 'Reemplazar comprobante' : 'Subir comprobante'}
                        className={`cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 ${
                          uploadingExpId === exp.id ? 'opacity-50' : ''
                        }`}
                      >
                        <Paperclip className="h-4 w-4" />
                        <input
                          type="file"
                          accept=".pdf,image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploadingExpId === exp.id}
                          onChange={(e) => {
                            handleUploadExpenseAttachment(exp.id, e.target.files?.[0] || null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
