import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Lock, Unlock } from 'lucide-react';
import { api } from '../lib/api';
import { SecurityConfirmModal } from './SecurityConfirmModal';
import type { PreventaAssessment } from '../types';

interface Props {
  opportunityId: number;
  preventa: PreventaAssessment | null | undefined;
  onUpdated: () => Promise<void>;
}

export function PreventaSection({ opportunityId, preventa, onUpdated }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenError, setReopenError] = useState('');

  const [customerNeed, setCustomerNeed] = useState('');
  const [siteScope, setSiteScope] = useState('');
  const [existingInfrastructure, setExistingInfrastructure] = useState('');
  const [connectivityPower, setConnectivityPower] = useState('');
  const [risks, setRisks] = useState('');
  const [fieldVisitRequired, setFieldVisitRequired] = useState(false);
  const [visitDate, setVisitDate] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');

  useEffect(() => {
    setCustomerNeed(preventa?.customerNeed || '');
    setSiteScope(preventa?.siteScope || '');
    setExistingInfrastructure(preventa?.existingInfrastructure || '');
    setConnectivityPower(preventa?.connectivityPower || '');
    setRisks(preventa?.risks || '');
    setFieldVisitRequired(Boolean(preventa?.fieldVisitRequired));
    setVisitDate(preventa?.visitDate ? preventa.visitDate.slice(0, 10) : '');
    setEvidenceSummary(preventa?.evidenceSummary || '');
    setError('');
  }, [preventa, opportunityId]);

  const completed = preventa?.status === 'COMPLETED';

  const missing = useMemo(() => {
    const list: string[] = [];
    if (!customerNeed.trim()) list.push('Necesidad');
    if (!siteScope.trim()) list.push('Sitios y alcance');
    if (!existingInfrastructure.trim()) list.push('Infraestructura');
    if (!connectivityPower.trim()) list.push('Conectividad/Energía');
    if (!risks.trim()) list.push('Riesgos');
    if (fieldVisitRequired && !visitDate) list.push('Fecha visita');
    if (fieldVisitRequired && !evidenceSummary.trim()) list.push('Evidencias');
    return list;
  }, [
    customerNeed,
    siteScope,
    existingInfrastructure,
    connectivityPower,
    risks,
    fieldVisitRequired,
    visitDate,
    evidenceSummary,
  ]);

  const submitAction = async (action: 'save' | 'complete') => {
    setSaving(true);
    setError('');
    try {
      await api.put(`/api/opportunities/${opportunityId}/preventa`, {
        action,
        customerNeed,
        siteScope,
        existingInfrastructure,
        connectivityPower,
        risks,
        fieldVisitRequired,
        visitDate: visitDate || null,
        evidenceSummary,
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando relevamiento');
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async ({
    currentPassword,
    justification,
  }: {
    currentPassword: string;
    justification: string;
  }) => {
    setSaving(true);
    setReopenError('');
    try {
      await api.put(`/api/opportunities/${opportunityId}/preventa`, {
        action: 'reopen',
        currentPassword,
        justification,
      });
      setReopenOpen(false);
      await onUpdated();
    } catch (err) {
      setReopenError(err instanceof Error ? err.message : 'No se pudo reabrir');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          {completed ? (
            <Lock className="h-4 w-4 text-emerald-600" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-slate-400" />
          )}
          <span className="text-sm font-bold text-[#112240]">Relevamiento Preventa</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              completed
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {completed
              ? `Cerrado${preventa?.completedBy ? ` por ${preventa.completedBy.nombre}` : ''}`
              : missing.length === 0
                ? 'Listo para cerrar'
                : `Faltan ${missing.length}`}
          </span>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-slate-100 p-4">
          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}

          {!completed && missing.length > 0 && (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              Para completar falta: <strong>{missing.join(', ')}</strong>
            </div>
          )}

          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Necesidad del cliente *
              </label>
              <textarea
                rows={2}
                disabled={completed}
                value={customerNeed}
                onChange={(e) => setCustomerNeed(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Sitios y alcance *
              </label>
              <textarea
                rows={2}
                disabled={completed}
                value={siteScope}
                onChange={(e) => setSiteScope(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Infraestructura existente *
                </label>
                <textarea
                  rows={2}
                  disabled={completed}
                  value={existingInfrastructure}
                  onChange={(e) => setExistingInfrastructure(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Conectividad y energía *
                </label>
                <textarea
                  rows={2}
                  disabled={completed}
                  value={connectivityPower}
                  onChange={(e) => setConnectivityPower(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Riesgos *</label>
              <input
                type="text"
                disabled={completed}
                value={risks}
                onChange={(e) => setRisks(e.target.value)}
                placeholder="Indicá 'Sin riesgos identificados' si no hay"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                disabled={completed}
                checked={fieldVisitRequired}
                onChange={(e) => setFieldVisitRequired(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Requirió visita técnica en campo
            </label>

            {fieldVisitRequired && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="date"
                  disabled={completed}
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
                />
                <input
                  type="text"
                  disabled={completed}
                  value={evidenceSummary}
                  onChange={(e) => setEvidenceSummary(e.target.value)}
                  placeholder="Evidencias (fotos, planos, acta...)"
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-50"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {completed ? (
              <button
                type="button"
                onClick={() => {
                  setReopenError('');
                  setReopenOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <Unlock className="h-3.5 w-3.5" />
                Reabrir relevamiento
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => submitAction('save')}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Guardar borrador
                </button>
                <button
                  type="button"
                  disabled={saving || missing.length > 0}
                  onClick={() => submitAction('complete')}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  Completar y congelar
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <SecurityConfirmModal
        open={reopenOpen}
        title="Reabrir Relevamiento Preventa"
        description="Esta ficha ya fue completada y congelada. Reabrirla quedará registrado en Auditoría."
        confirmLabel="Reabrir ficha"
        variant="primary"
        loading={saving}
        error={reopenError}
        onCancel={() => setReopenOpen(false)}
        onConfirm={handleReopen}
      />
    </div>
  );
}
