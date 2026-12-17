import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Receipt, TrendingUp, Wallet, X } from 'lucide-react';
import { api } from '../../lib/api';
import { EXPENSE_CATEGORY_META, INVOICE_TYPE_META, formatMoney, round2 } from '../../lib/format';
import type {
  Currency,
  ExpenseCategory,
  InvoiceType,
  ProjectSummary,
  Supplier,
} from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  fixedProjectId?: number;
  defaultUsdRate?: number;
}

type EntryMode = 'EMITIDA' | 'RECIBIDA' | 'GASTO';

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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Campos comunes
  const [projectId, setProjectId] = useState<number | ''>(fixedProjectId ?? '');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [exchangeRate, setExchangeRate] = useState(String(defaultUsdRate));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Campos factura
  const [invoiceType, setInvoiceType] = useState<InvoiceType>('FACTURA_A');
  const [number, setNumber] = useState('');
  const [supplierId, setSupplierId] = useState<number | ''>('');
  const [netAmount, setNetAmount] = useState('');
  const [ivaRatePct, setIvaRatePct] = useState('21');
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  const [showTaxes, setShowTaxes] = useState(false);
  const [retIva, setRetIva] = useState('0');
  const [perIva, setPerIva] = useState('0');
  const [retIibb, setRetIibb] = useState('0');
  const [perIibb, setPerIibb] = useState('0');
  const [retGan, setRetGan] = useState('0');

  // Campos gasto sin factura
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('VIATICOS');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    setProjectId(fixedProjectId ?? '');
    setCurrency('ARS');
    setExchangeRate(String(defaultUsdRate));
    setDate(new Date().toISOString().slice(0, 10));
    setInvoiceType('FACTURA_A');
    setNumber('');
    setSupplierId('');
    setNetAmount('');
    setIvaRatePct('21');
    setAlreadyPaid(false);
    setShowTaxes(false);
    setRetIva('0');
    setPerIva('0');
    setRetIibb('0');
    setPerIibb('0');
    setRetGan('0');
    setExpCategory('VIATICOS');
    setExpDesc('');
    setExpAmount('');

    Promise.all([
      fixedProjectId ? Promise.resolve([]) : api.get<ProjectSummary[]>('/api/projects'),
      api.get<Supplier[]>('/api/suppliers'),
    ])
      .then(([pRes, sRes]) => {
        setProjects(pRes);
        setSuppliers(sRes);
      })
      .catch(() => {});
  }, [open, fixedProjectId, defaultUsdRate]);

  if (!open) return null;

  const netVal = Number(netAmount) || 0;
  const ivaVal = round2(netVal * ((Number(ivaRatePct) || 0) / 100));
  const totalPreview = round2(netVal + ivaVal + (Number(perIva) || 0) + (Number(perIibb) || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProjectId = fixedProjectId || projectId;
    if (!targetProjectId) {
      setError('Seleccioná un proyecto.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (mode === 'GASTO') {
        await api.post(`/api/projects/${targetProjectId}/expenses`, {
          category: expCategory,
          description: expDesc.trim(),
          date,
          currency,
          exchangeRate: Number(exchangeRate) || defaultUsdRate,
          amount: Number(expAmount),
        });
      } else {
        await api.post(`/api/projects/${targetProjectId}/invoices`, {
          direction: mode,
          invoiceType,
          number: number.trim(),
          issueDate: date,
          status: alreadyPaid ? 'PAGADA' : 'PENDIENTE',
          paidAt: alreadyPaid ? date : null,
          supplierId: mode === 'RECIBIDA' && supplierId ? supplierId : null,
          currency,
          exchangeRate: Number(exchangeRate) || defaultUsdRate,
          netAmount: netVal,
          ivaRatePct: Number(ivaRatePct) || 0,
          retencionesIva: Number(retIva) || 0,
          percepcionesIva: Number(perIva) || 0,
          retencionesIibb: Number(retIibb) || 0,
          percepcionesIibb: Number(perIibb) || 0,
          retencionesGanancias: Number(retGan) || 0,
        });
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
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Paso 1: Elegir tipo */}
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

        {/* Paso 2: Datos mínimos */}
        {step === 2 && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {!fixedProjectId && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Proyecto *
                </label>
                <select
                  required
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Seleccionar proyecto...</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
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
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Fecha
                    </label>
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
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo</label>
                    <select
                      value={invoiceType}
                      onChange={(e) => setInvoiceType(e.target.value as InvoiceType)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                    >
                      {Object.entries(INVOICE_TYPE_META).map(([k, m]) => (
                        <option key={k} value={k}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      N° Comprobante *
                    </label>
                    <input
                      required
                      type="text"
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      placeholder="0001-00001234"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {mode === 'RECIBIDA' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Proveedor
                    </label>
                    <select
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="">Opcional / Otro</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Fecha</label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as Currency)}
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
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
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Neto Gravado *
                    </label>
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={netAmount}
                      onChange={(e) => setNetAmount(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">IVA</label>
                    <select
                      value={ivaRatePct}
                      onChange={(e) => setIvaRatePct(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="21">21%</option>
                      <option value="10.5">10.5%</option>
                      <option value="27">27%</option>
                      <option value="0">0% / Exento</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
                  <span className="text-xs font-medium text-slate-500">Total calculado</span>
                  <span className="text-base font-bold text-[#112240]">
                    {formatMoney(totalPreview, currency)}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={alreadyPaid}
                    onChange={(e) => setAlreadyPaid(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  {mode === 'EMITIDA' ? 'Ya está cobrada' : 'Ya está pagada'}
                </label>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowTaxes(!showTaxes)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#29A8DC] hover:underline"
                  >
                    {showTaxes ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    ¿Tiene retenciones o percepciones?
                  </button>
                  {showTaxes && (
                    <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5">
                      <div>
                        <label className="block text-[10px] text-slate-500">Ret. IVA</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={retIva}
                          onChange={(e) => setRetIva(e.target.value)}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500">Per. IVA</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={perIva}
                          onChange={(e) => setPerIva(e.target.value)}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500">Ret. IIBB</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={retIibb}
                          onChange={(e) => setRetIibb(e.target.value)}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500">Per. IIBB</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={perIibb}
                          onChange={(e) => setPerIibb(e.target.value)}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500">Ret. Gan.</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={retGan}
                          onChange={(e) => setRetGan(e.target.value)}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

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
