import React, { useEffect, useState } from 'react';
import { ArrowLeft, Receipt, TrendingUp, Wallet, X } from 'lucide-react';
import { api } from '../../lib/api';
import { uploadFinanceAttachment } from '../../lib/attachments';
import { EXPENSE_CATEGORY_META, round2 } from '../../lib/format';
import { DEFAULT_VAT_ROWS, summarizeVatRows } from '../../lib/invoiceVat';
import type { Currency, ExpenseCategory, ProjectSummary, Supplier } from '../../types';
import { FinanceInvoiceFields, type InvoiceFormState } from './FinanceInvoiceFields';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  fixedProjectId?: number;
  defaultUsdRate?: number;
}

type EntryMode = 'EMITIDA' | 'RECIBIDA' | 'GASTO';

const INITIAL_INVOICE_FORM: InvoiceFormState = {
  invoiceType: 'FACTURA_A',
  number: '',
  supplierId: '',
  vatRows: DEFAULT_VAT_ROWS,
  alreadyPaid: false,
  retIva: '0',
  perIva: '0',
  retIibb: '0',
  perIibb: '0',
  retGan: '0',
};

export function FinanceEntryWizardModal({
  open,
  onClose,
  onSaved,
  fixedProjectId,
  defaultUsdRate = 1200,
}: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [mode, setMode] = useState<EntryMode>('EMITIDA');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [users, setUsers] = useState<{ id: number; nombre: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [projectId, setProjectId] = useState<number | 'GENERAL' | ''>(fixedProjectId ?? '');
  const [assignedUserId, setAssignedUserId] = useState<number | ''>('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [exchangeRate, setExchangeRate] = useState(String(defaultUsdRate));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [invoiceForm, setInvoiceForm] = useState<InvoiceFormState>(INITIAL_INVOICE_FORM);

  const [expCategory, setExpCategory] = useState<ExpenseCategory>('VIATICOS');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    setProjectId(fixedProjectId ?? '');
    setAssignedUserId('');
    setCurrency('ARS');
    setExchangeRate(String(defaultUsdRate));
    setDate(new Date().toISOString().slice(0, 10));
    setInvoiceForm(INITIAL_INVOICE_FORM);
    setExpCategory('VIATICOS');
    setExpDesc('');
    setExpAmount('');
    setAttachmentFile(null);

    Promise.all([
      fixedProjectId ? Promise.resolve([]) : api.get<ProjectSummary[]>('/api/projects'),
      api.get<Supplier[]>('/api/suppliers'),
      fixedProjectId
        ? Promise.resolve([])
        : api.get<{ id: number; nombre: string }[]>('/api/opportunities/owners').catch(() => []),
    ])
      .then(([pRes, sRes, uRes]) => {
        setProjects(pRes);
        setSuppliers(sRes);
        setUsers(uRes);
      })
      .catch(() => {});
  }, [open, fixedProjectId, defaultUsdRate]);

  if (!open) return null;

  const vatSummary = summarizeVatRows(invoiceForm.vatRows);
  const totalPreview = round2(
    vatSummary.netAmount +
      vatSummary.ivaAmount +
      (Number(invoiceForm.perIva) || 0) +
      (Number(invoiceForm.perIibb) || 0),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isGeneral = !fixedProjectId && projectId === 'GENERAL';
    const targetProjectId = fixedProjectId || (isGeneral ? null : projectId);
    if (!isGeneral && !targetProjectId) {
      setError('Seleccioná un proyecto o Gastos Generales.');
      return;
    }
    if (isGeneral && !assignedUserId) {
      setError('Seleccioná el usuario asignado al gasto general.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (mode === 'GASTO') {
        const endpoint = isGeneral
          ? '/api/finance/general-expenses'
          : `/api/projects/${targetProjectId}/expenses`;
        const created = await api.post<{ id: number }>(endpoint, {
          category: expCategory,
          description: expDesc.trim(),
          date,
          currency,
          exchangeRate: Number(exchangeRate) || defaultUsdRate,
          amount: Number(expAmount),
          ...(isGeneral ? { assignedUserId: Number(assignedUserId) } : {}),
        });
        if (attachmentFile) {
          await uploadFinanceAttachment('expenses', created.id, attachmentFile);
        }
      } else {
        const endpoint = isGeneral
          ? '/api/finance/general-invoices'
          : `/api/projects/${targetProjectId}/invoices`;
        const created = await api.post<{ id: number }>(endpoint, {
          direction: isGeneral ? 'RECIBIDA' : mode,
          invoiceType: invoiceForm.invoiceType,
          number: invoiceForm.number.trim(),
          issueDate: date,
          status: invoiceForm.alreadyPaid ? 'PAGADA' : 'PENDIENTE',
          paidAt: invoiceForm.alreadyPaid ? new Date().toLocaleDateString('en-CA') : null,
          supplierId:
            (isGeneral || mode === 'RECIBIDA') && invoiceForm.supplierId
              ? invoiceForm.supplierId
              : null,
          currency,
          exchangeRate: Number(exchangeRate) || defaultUsdRate,
          netAmount: vatSummary.netAmount,
          ivaRatePct: vatSummary.effectiveRatePct,
          ivaAmount: vatSummary.ivaAmount,
          ivaBreakdown: vatSummary.breakdown,
          retencionesIva: Number(invoiceForm.retIva) || 0,
          percepcionesIva: Number(invoiceForm.perIva) || 0,
          retencionesIibb: Number(invoiceForm.retIibb) || 0,
          percepcionesIibb: Number(invoiceForm.perIibb) || 0,
          retencionesGanancias: Number(invoiceForm.retGan) || 0,
          ...(isGeneral ? { assignedUserId: Number(assignedUserId) } : {}),
        });
        if (attachmentFile) {
          await uploadFinanceAttachment('invoices', created.id, attachmentFile);
        }
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando movimiento');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#112240]">Registrar Movimiento</h2>
            <p className="text-xs text-slate-400">Paso {step} de 2</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
        )}

        {step === 1 && (
          <div className="mt-4 space-y-3">
            <h3 className="text-sm font-bold text-[#112240]">1. ¿Qué querés cargar?</h3>

            <button
              type="button"
              onClick={() => {
                setMode('EMITIDA');
                setStep(2);
              }}
              className="flex w-full items-center gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-emerald-500 hover:bg-emerald-50/40"
            >
              <div className="rounded-lg bg-emerald-100 p-2.5 text-emerald-700">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#112240]">Facturé a un cliente</div>
                <div className="text-xs text-slate-500">Factura emitida (venta / abono)</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('RECIBIDA');
                setStep(2);
              }}
              className="flex w-full items-center gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-indigo-500 hover:bg-indigo-50/40"
            >
              <div className="rounded-lg bg-indigo-100 p-2.5 text-indigo-700">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#112240]">Factura de un proveedor</div>
                <div className="text-xs text-slate-500">Compra de equipos, insumos o servicios</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('GASTO');
                setStep(2);
              }}
              className="flex w-full items-center gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-amber-500 hover:bg-amber-50/40"
            >
              <div className="rounded-lg bg-amber-100 p-2.5 text-amber-700">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#112240]">
                  Gasto sin factura / caja chica
                </div>
                <div className="text-xs text-slate-500">
                  Viáticos, fletes, peajes o jornales informales
                </div>
              </div>
            </button>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {!fixedProjectId && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Destino (Proyecto o Gastos Generales) *
                  </label>
                  <select
                    required
                    value={projectId}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'GENERAL') {
                        setProjectId('GENERAL');
                        if (mode === 'EMITIDA') setMode('RECIBIDA');
                      } else {
                        setProjectId(val ? Number(val) : '');
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Seleccionar destino...</option>
                    {mode !== 'EMITIDA' && (
                      <option value="GENERAL">Gastos Generales (sin proyecto)</option>
                    )}
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {projectId === 'GENERAL' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Usuario asignado al gasto *
                    </label>
                    <select
                      required
                      value={assignedUserId}
                      onChange={(e) =>
                        setAssignedUserId(e.target.value ? Number(e.target.value) : '')
                      }
                      className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm"
                    >
                      <option value="">Seleccionar responsable...</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {mode === 'GASTO' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Categoría
                    </label>
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      {Object.entries(EXPENSE_CATEGORY_META).map(([k, m]) => (
                        <option key={k} value={k}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Fecha</label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Descripción *
                  </label>
                  <input
                    required
                    type="text"
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Ej: Flete de materiales a obra"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Monto *
                    </label>
                    <input
                      required
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Moneda
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as Currency)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="ARS">ARS</option>
                      <option value="USD">USD</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">TC</label>
                    <input
                      type="number"
                      min="1"
                      value={exchangeRate}
                      onChange={(e) => setExchangeRate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </>
            ) : (
              <FinanceInvoiceFields
                mode={mode}
                form={invoiceForm}
                date={date}
                currency={currency}
                exchangeRate={exchangeRate}
                suppliers={suppliers}
                totalPreview={totalPreview}
                onChangeForm={(patch) => setInvoiceForm((prev) => ({ ...prev, ...patch }))}
                onChangeDate={setDate}
                onChangeCurrency={setCurrency}
                onChangeExchangeRate={setExchangeRate}
              />
            )}

            <div className="pt-1">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Adjuntar comprobante PDF / Imagen (opcional)
              </label>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
              />
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600"
              >
                <ArrowLeft className="h-4 w-4" />
                Atrás
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#29A8DC] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
