import { useCallback, useEffect, useState } from 'react';
import { Edit3, Trash2, UserPlus, Users } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { CommissionsOverviewResponse, Currency, ProjectCommissionItem } from '../types';
import {
  ProjectCommissionModal,
  type ProjectCommissionModalState,
  type TeamOption,
} from './projectCommissions/ProjectCommissionModal';

interface Props {
  projectId: number;
  projectCurrency: Currency;
}

export function ProjectCommissionsTab({ projectId, projectCurrency }: Props) {
  const { isAdmin, user } = useAuth();
  const canEditOption = isAdmin || user?.role === 'PM';
  const [data, setData] = useState<CommissionsOverviewResponse | null>(null);
  const [team, setTeam] = useState<TeamOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingOption, setUpdatingOption] = useState(false);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<ProjectCommissionModalState | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [comms, owners] = await Promise.all([
        api.get<CommissionsOverviewResponse>(`/api/commissions?projectId=${projectId}`),
        api.get<TeamOption[]>('/api/opportunities/owners').catch(() => [] as TeamOption[]),
      ]);
      setData(comms);
      setTeam(owners);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando personas y comisiones');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAddModal = () => {
    const defaultBase = data?.projectBase?.extraBaseAmount ?? 0;
    const defaultRate = data?.projectBase?.exchangeRate ?? data?.defaultUsdRate ?? 1200;
    setModal({
      personType: 'USER',
      userId: '',
      personName: '',
      roleLabel: 'Vendedor',
      commissionPct: 5,
      baseAmount: String(defaultBase),
      paidAmount: '0',
      exchangeRate: String(defaultRate),
      status: 'PENDIENTE',
      notes: '',
    });
  };

  const handleQuickPay = async (id: number) => {
    try {
      await api.patch(`/api/commissions/${id}`, {
        status: 'PAGADA',
        paidAt: new Date().toISOString().slice(0, 10),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error marcando como pagada');
    }
  };

  const handleDelete = async (c: ProjectCommissionItem) => {
    const name = c.user?.nombre || c.personName || 'esta persona';
    if (!window.confirm(`¿Quitar a ${name} de las comisiones del proyecto?`)) return;
    try {
      await api.delete(`/api/commissions/${c.id}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando comisión');
    }
  };

  const handleSelectOptionGroup = async (nextOption: string) => {
    setUpdatingOption(true);
    setError('');
    try {
      await api.patch(`/api/projects/${projectId}/commissions/option`, {
        selectedOptionGroup: nextOption || null,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando opción del presupuesto');
    } finally {
      setUpdatingOption(false);
    }
  };

  const baseCur = data?.projectBase?.currency || projectCurrency;
  const curTotals = data?.totalsByCurrency[baseCur] || { total: 0, paid: 0, pending: 0 };
  const fallbackExchangeRate = data?.projectBase?.exchangeRate || data?.defaultUsdRate || 1200;
  const availableOptions = data?.projectBase?.availableOptionGroups ?? [];
  const showOptionSelector =
    availableOptions.length >= 2 && !data?.projectBase?.combineOptionTotals;
  const activeOption = data?.projectBase?.selectedOptionGroup || '';

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showOptionSelector && (
        <div
          className={`flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
            activeOption
              ? 'border-sky-200 bg-sky-50/70 text-[#0C3A5E]'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="text-xs">
            <div className="font-bold">
              {activeOption
                ? `Opción elegida del presupuesto: ${activeOption}`
                : 'Presupuesto con múltiples opciones sin definir'}
            </div>
            <div className="mt-0.5 opacity-85">
              {activeOption
                ? 'Las comisiones pendientes se calculan únicamente sobre el valor de referencia de esta opción.'
                : 'Seleccioná la opción que aprobó el cliente para calcular las comisiones sobre esa alternativa y no sobre la suma de todas.'}
            </div>
          </div>
          {canEditOption && (
            <div className="flex items-center gap-2">
              <select
                value={activeOption}
                disabled={updatingOption}
                onChange={(e) => handleSelectOptionGroup(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#071A2B] outline-none focus:border-[#29A8DC] disabled:opacity-50"
              >
                <option value="">Todas las opciones (sin filtrar)</option>
                {availableOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Valor de Referencia</div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {formatMoney(data?.projectBase?.extraBaseAmount ?? 0, baseCur)}
          </div>
          <div className="text-[11px] text-slate-400">Antes del markup de Iotek</div>
          {activeOption && !data?.projectBase?.combineOptionTotals && (
            <span className="mt-1 inline-block rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-[#0C3A5E]">
              Opción: {activeOption}
            </span>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Total Comisiones</div>
          <div className="mt-1 text-xl font-bold text-[#112240]">
            {formatMoney(curTotals.total, baseCur)}
          </div>
          {baseCur === 'USD' && (
            <div className="text-[11px] font-medium text-emerald-700">
              ≈ {formatMoney(data?.totalsInArs?.total ?? 0, 'ARS')}
            </div>
          )}
          <div className="text-[11px] text-slate-400">
            {data?.items.length ?? 0} persona(s) involucrada(s)
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Pendiente de Pago</div>
          <div className="mt-1 text-xl font-bold text-amber-700">
            {formatMoney(curTotals.pending, baseCur)}
          </div>
          {baseCur === 'USD' && (
            <div className="text-[11px] font-medium text-emerald-700">
              ≈ {formatMoney(data?.totalsInArs?.pending ?? 0, 'ARS')}
            </div>
          )}
          <div className="text-[11px] text-slate-400">Saldo por liquidar</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">Pagado</div>
          <div className="mt-1 text-xl font-bold text-emerald-700">
            {formatMoney(curTotals.paid, baseCur)}
          </div>
          {baseCur === 'USD' && (
            <div className="text-[11px] text-slate-500">
              ≈ {formatMoney(data?.totalsInArs?.paid ?? 0, 'ARS')}
            </div>
          )}
          <div className="text-[11px] text-slate-400">Liquidado a la fecha</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#29A8DC]" />
          <div>
            <h3 className="text-sm font-bold text-[#112240]">Personas Involucradas & Comisiones</h3>
            <p className="text-xs text-slate-500">
              Agregá usuarios del sistema o colaboradores externos que comisionan en este proyecto.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2295c4]"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Agregar Persona
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Cargando personas involucradas...
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Todavía no hay personas con comisión asignada en este proyecto.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Persona</th>
                <th className="px-4 py-3">Rol / Participación</th>
                <th className="px-4 py-3 text-right">Base Referencia</th>
                <th className="px-4 py-3 text-center">%</th>
                <th className="px-4 py-3 text-right">Comisión</th>
                <th className="px-4 py-3 text-right">Pagado</th>
                <th className="px-4 py-3 text-center">Estado</th>
                {isAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((c) => {
                const displayName = c.user?.nombre || c.personName || 'Sin nombre';
                const roleDisplay = c.roleLabel || c.user?.role || 'Externo';
                return (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#112240]">{displayName}</span>
                        {!c.userId && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Externo
                          </span>
                        )}
                      </div>
                      {c.notes && (
                        <div className="mt-0.5 text-[11px] text-slate-400">{c.notes}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{roleDisplay}</td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatMoney(c.baseAmount, c.currency)}
                    </td>
                    <td className="px-4 py-3 text-center font-semibold text-[#112240]">
                      {c.commissionPct}%
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#112240]">
                      <div>{formatMoney(c.commissionAmount, c.currency)}</div>
                      {c.currency === 'USD' && c.commissionAmountArs !== undefined && (
                        <div className="text-[10px] font-medium text-emerald-700">
                          ≈ {formatMoney(c.commissionAmountArs, 'ARS')} (TC $
                          {c.effectiveExchangeRate})
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      <div>{formatMoney(c.paidAmount, c.currency)}</div>
                      {c.currency === 'USD' &&
                        c.paidAmountArs !== undefined &&
                        c.paidAmount > 0 && (
                          <div className="text-[10px] text-slate-400">
                            ≈ {formatMoney(c.paidAmountArs, 'ARS')}
                          </div>
                        )}
                      {c.paidAt && (
                        <div className="text-[10px] text-slate-400">{formatDate(c.paidAt)}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          c.status === 'PAGADA'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.status === 'PARCIAL'
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {c.status !== 'PAGADA' && (
                            <button
                              type="button"
                              onClick={() => handleQuickPay(c.id)}
                              className="rounded bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Pagada
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setModal({
                                id: c.id,
                                personType: c.userId ? 'USER' : 'EXTERNAL',
                                userId: c.userId ?? '',
                                personName: c.personName ?? '',
                                roleLabel: c.roleLabel ?? '',
                                commissionPct: c.commissionPct,
                                baseAmount: String(c.baseAmount),
                                paidAmount: String(c.paidAmount),
                                exchangeRate: c.effectiveExchangeRate
                                  ? String(c.effectiveExchangeRate)
                                  : '',
                                status: c.status,
                                notes: c.notes ?? '',
                              })
                            }
                            className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
                            title="Editar"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c)}
                            className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                            title="Quitar"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ProjectCommissionModal
        modal={modal}
        projectId={projectId}
        baseCur={baseCur}
        fallbackExchangeRate={fallbackExchangeRate}
        team={team}
        onChange={setModal}
        onClose={() => setModal(null)}
        onSaved={loadData}
        onError={setError}
      />
    </div>
  );
}
