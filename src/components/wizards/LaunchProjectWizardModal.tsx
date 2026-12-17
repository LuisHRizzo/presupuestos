import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, FolderKanban, Sparkles, X } from 'lucide-react';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import type {
  Client,
  GanttTemplateKey,
  Opportunity,
  PaginatedResponse,
  ProjectSummary,
  Quote,
  Role,
} from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  initialOpportunity?: Opportunity | null;
}

interface TeamUser {
  id: number;
  nombre: string;
  role: Role;
}

const TEMPLATES: { key: GanttTemplateKey | 'NONE'; label: string; desc: string }[] = [
  { key: 'CCTV_ESTANDAR', label: 'CCTV Estándar', desc: '4 fases · 7 tareas encadenadas' },
  { key: 'CONTROL_ACCESOS', label: 'Control de Accesos', desc: '3 fases · 5 tareas encadenadas' },
  { key: 'DOMOTICA', label: 'Domótica', desc: '3 fases · 5 tareas encadenadas' },
  { key: 'NONE', label: 'En blanco', desc: 'Solo fases básicas sin fechas' },
];

export function LaunchProjectWizardModal({ open, onClose, initialOpportunity }: Props) {
  const navigate = useNavigate();
  const { isPrivileged } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [clients, setClients] = useState<Client[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [team, setTeam] = useState<TeamUser[]>([]);
  const [error, setError] = useState('');
  const [launching, setLaunching] = useState(false);

  // Paso 1
  const [quoteId, setQuoteId] = useState<number | ''>('');
  const [clientId, setClientId] = useState<number | ''>('');
  const [name, setName] = useState('');
  const [hasPO, setHasPO] = useState(false);
  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState('');

  // Paso 2
  const [templateKey, setTemplateKey] = useState<GanttTemplateKey | 'NONE'>('CCTV_ESTANDAR');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pmId, setPmId] = useState<number | ''>('');

  // Paso 3
  const [iibbRate, setIibbRate] = useState('3.5');

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    setTemplateKey('CCTV_ESTANDAR');
    setStartDate(new Date().toISOString().slice(0, 10));
    setPmId('');
    setIibbRate('3.5');

    if (initialOpportunity) {
      const approved =
        (initialOpportunity.quotes || []).find((q) => q.status === 'APPROVED') ||
        initialOpportunity.quotes?.[0];
      setQuoteId(approved?.id ?? '');
      setClientId(initialOpportunity.clientId);
      setName(initialOpportunity.title);
      setHasPO(Boolean(initialOpportunity.hasPurchaseOrder));
      setPoNumber(initialOpportunity.purchaseOrderNumber || '');
      setPoDate(
        initialOpportunity.purchaseOrderDate ? initialOpportunity.purchaseOrderDate.slice(0, 10) : '',
      );
    } else {
      setQuoteId('');
      setClientId('');
      setName('');
      setHasPO(false);
      setPoNumber('');
      setPoDate('');
    }

    Promise.all([
      api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
      api.get<PaginatedResponse<Quote>>('/api/quotes?status=APPROVED&pageSize=50'),
      isPrivileged ? api.get<TeamUser[]>('/api/opportunities/owners') : Promise.resolve([]),
    ])
      .then(([cRes, qRes, tRes]) => {
        setClients(cRes.items);
        setQuotes(qRes.items);
        setTeam(tRes);
      })
      .catch(() => {});
  }, [open, initialOpportunity, isPrivileged]);

  if (!open) return null;

  const handleSelectQuote = (val: string) => {
    const id = val ? Number(val) : '';
    setQuoteId(id);
    if (id) {
      const found = quotes.find((q) => q.id === id);
      if (found) {
        if (found.clientId) setClientId(found.clientId);
        if (found.projectName) setName(found.projectName);
      }
    }
  };

  const handleLaunch = async () => {
    setLaunching(true);
    setError('');
    try {
      if (initialOpportunity && hasPO) {
        await api.patch(`/api/opportunities/${initialOpportunity.id}`, {
          hasPurchaseOrder: true,
          purchaseOrderNumber: poNumber.trim() || null,
          purchaseOrderDate: poDate || null,
        });
      }

      const created = await api.post<ProjectSummary>('/api/projects', {
        name: name.trim(),
        clientId: clientId || undefined,
        opportunityId: initialOpportunity?.id ?? null,
        quoteId: quoteId || null,
        pmId: pmId || undefined,
        startDate: startDate || null,
        iibbRatePct: Number(iibbRate) || 3.5,
        createDefaultPhases: templateKey === 'NONE',
      });

      if (templateKey !== 'NONE') {
        await api.post(`/api/projects/${created.id}/apply-template`, {
          templateKey,
          startDate: startDate || undefined,
        });
      }

      onClose();
      navigate(`/projects/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error lanzando proyecto');
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#112240]">
              <FolderKanban className="h-5 w-5 text-[#29A8DC]" />
              Lanzar Proyecto
            </h2>
            <p className="text-xs text-slate-400">Paso {step} de 3</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex gap-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 flex-1 rounded-full ${
                n <= step ? 'bg-emerald-500' : 'bg-slate-100'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Paso 1: Datos base */}
        {step === 1 && (
          <div className="mt-4 space-y-3">
            <h3 className="text-sm font-bold text-[#112240]">1. Datos del Proyecto y OC</h3>

            {!initialOpportunity && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Importar desde Presupuesto Aprobado (opcional)
                </label>
                <select
                  value={quoteId}
                  onChange={(e) => handleSelectQuote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Crear sin presupuesto vinculado...</option>
                  {quotes.map((qt) => (
                    <option key={qt.id} value={qt.id}>
                      {qt.numero} — {qt.projectName || qt.client?.nombre} (
                      {formatMoney(qt.total, qt.currency)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Cliente *</label>
              <select
                disabled={Boolean(initialOpportunity)}
                value={clientId}
                onChange={(e) => setClientId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              >
                <option value="">Seleccionar cliente...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nombre del Proyecto *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: CCTV + Control de Accesos Planta Sur"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            {initialOpportunity && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#112240]">
                  <input
                    type="checkbox"
                    checked={hasPO}
                    onChange={(e) => setHasPO(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Tiene Orden de Compra (OC) recibida
                </label>
                {hasPO && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={poNumber}
                      onChange={(e) => setPoNumber(e.target.value)}
                      placeholder="N° Orden de Compra"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <input
                      type="date"
                      value={poDate}
                      onChange={(e) => setPoDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={!clientId || !name.trim()}
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-40"
              >
                Siguiente
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Paso 2: Cronograma y equipo */}
        {step === 2 && (
          <div className="mt-4 space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#112240]">
              <Sparkles className="h-4 w-4 text-[#29A8DC]" />
              2. Elegí el cronograma inicial (Gantt)
            </h3>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => setTemplateKey(tpl.key)}
                  className={`rounded-xl border p-3 text-left transition ${
                    templateKey === tpl.key
                      ? 'border-[#29A8DC] bg-sky-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-bold text-[#112240]">{tpl.label}</div>
                  <div className="text-[11px] text-slate-500">{tpl.desc}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Fecha de inicio
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Project Manager
                </label>
                <select
                  value={pmId}
                  onChange={(e) => setPmId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Asignarme a mí</option>
                  {team.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
              </div>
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
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4]"
              >
                Siguiente
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Paso 3: Confirmación */}
        {step === 3 && (
          <div className="mt-4 space-y-4">
            <h3 className="text-sm font-bold text-[#112240]">3. Confirmar y crear</h3>

            <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900">
              <div className="text-sm font-bold text-[#112240]">{name}</div>
              <div>
                • Se creará el proyecto con {quoteId ? 'materiales y alcance del presupuesto' : 'estructura base'}.
              </div>
              <div>
                • Cronograma:{' '}
                <span className="font-semibold">
                  {TEMPLATES.find((t) => t.key === templateKey)?.label}
                </span>{' '}
                desde {startDate}.
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Alícuota IIBB del proyecto (%) — editable según jurisdicción
              </label>
              <input
                type="number"
                min="0"
                max="20"
                step="0.1"
                value={iibbRate}
                onChange={(e) => setIibbRate(e.target.value)}
                className="w-32 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600"
              >
                <ArrowLeft className="h-4 w-4" />
                Atrás
              </button>
              <button
                type="button"
                disabled={launching}
                onClick={handleLaunch}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {launching ? 'Creando...' : 'Lanzar Proyecto'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
