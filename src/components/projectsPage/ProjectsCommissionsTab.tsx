import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import type {
  CommissionsOverviewResponse,
  ProjectCommissionItem,
  ProjectSummary,
  User,
} from '../../types';
import { CommissionFormModal, type CommissionModalState } from './CommissionFormModal';

interface ProjectsCommissionsTabProps {
  isAdmin: boolean;
  onError: (msg: string) => void;
}

export function ProjectsCommissionsTab({ isAdmin, onError }: ProjectsCommissionsTabProps) {
  const [commissionsData, setCommissionsData] = useState<CommissionsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [commQ, setCommQ] = useState('');
  const [commStatusFilter, setCommStatusFilter] = useState('');
  const [commUserFilter, setCommUserFilter] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [commModal, setCommModal] = useState<CommissionModalState | null>(null);

  const loadCommissions = useCallback(async () => {
    setLoading(true);
    onError('');
    try {
      const params = new URLSearchParams();
      if (commQ.trim()) params.set('q', commQ.trim());
      if (commStatusFilter) params.set('status', commStatusFilter);
      if (commUserFilter) params.set('userId', commUserFilter);
      const qs = params.toString();
      const data = await api.get<CommissionsOverviewResponse>(
        `/api/commissions${qs ? `?${qs}` : ''}`,
      );
      setCommissionsData(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error cargando comisiones');
    } finally {
      setLoading(false);
    }
  }, [commQ, commStatusFilter, commUserFilter, onError]);

  useEffect(() => {
    loadCommissions();
    if (isAdmin && allUsers.length === 0) {
      api
        .get<User[]>('/api/users')
        .then(setAllUsers)
        .catch(() => {});
    }
    if (isAdmin && projects.length === 0) {
      api
        .get<ProjectSummary[]>('/api/projects')
        .then(setProjects)
        .catch(() => {});
    }
  }, [loadCommissions, isAdmin, allUsers.length, projects.length]);

  const handleSyncCommissions = async () => {
    setSyncing(true);
    onError('');
    try {
      await api.post('/api/commissions/sync', {});
      await loadCommissions();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error sincronizando comisiones');
    } finally {
      setSyncing(false);
    }
  };

  const handleQuickPayCommission = async (commId: number) => {
    try {
      await api.patch(`/api/commissions/${commId}`, {
        status: 'PAGADA',
        paidAt: new Date().toISOString().slice(0, 10),
      });
      await loadCommissions();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error marcando comisión pagada');
    }
  };

  const handleDeleteCommission = async (c: ProjectCommissionItem) => {
    const name = c.user?.nombre || c.personName || 'esta persona';
    if (!window.confirm(`¿Eliminar comisión de ${name} en ${c.project.code}?`)) return;
    try {
      await api.delete(`/api/commissions/${c.id}`);
      await loadCommissions();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando comisión');
    }
  };

  return (
    <div className="space-y-4">
      {commissionsData && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-500">Pendiente USD</div>
            <div className="mt-1 text-xl font-bold text-amber-700">
              {formatMoney(commissionsData.totalsByCurrency.USD.pending, 'USD')}
            </div>
            <div className="text-[11px] text-slate-400">
              Pagado: {formatMoney(commissionsData.totalsByCurrency.USD.paid, 'USD')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-500">Total a Pagar (en ARS)</div>
            <div className="mt-1 text-xl font-bold text-emerald-700">
              {formatMoney(
                commissionsData.totalsInArs?.pending ??
                  commissionsData.totalsByCurrency.ARS.pending,
                'ARS',
              )}
            </div>
            <div className="text-[11px] text-slate-400">
              Pagado:{' '}
              {formatMoney(
                commissionsData.totalsInArs?.paid ?? commissionsData.totalsByCurrency.ARS.paid,
                'ARS',
              )}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:col-span-2">
            <div className="text-xs font-semibold text-slate-500">Resumen por Usuario</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {commissionsData.summaryByUser.length === 0 ? (
                <span className="text-xs text-slate-400">Sin comisiones aún.</span>
              ) : (
                commissionsData.summaryByUser.map((u) => (
                  <div
                    key={u.key || u.nombre}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-bold text-[#112240]">{u.nombre}</span>
                    <span className="ml-1.5 text-slate-500">({u.count})</span>
                    {u.USD.pending > 0 && (
                      <span className="ml-2 font-semibold text-amber-700">
                        {formatMoney(u.USD.pending, 'USD')}
                      </span>
                    )}
                    {u.ARS.pending > 0 && (
                      <span className="ml-2 font-semibold text-amber-700">
                        {formatMoney(u.ARS.pending, 'ARS')}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={commQ}
              onChange={(e) => setCommQ(e.target.value)}
              placeholder="Buscar proyecto o cliente..."
              className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-[#29A8DC] focus:outline-none"
            />
          </div>
          <select
            value={commStatusFilter}
            onChange={(e) => setCommStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
          >
            <option value="">Todos los estados</option>
            <option value="PENDIENTE">Pendiente</option>
            <option value="PARCIAL">Parcial</option>
            <option value="PAGADA">Pagada</option>
          </select>
          {isAdmin && commissionsData && (
            <select
              value={commUserFilter}
              onChange={(e) => setCommUserFilter(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
            >
              <option value="">Todos los usuarios</option>
              {commissionsData.summaryByUser
                .filter((u) => u.userId !== null)
                .map((u) => (
                  <option key={u.userId!} value={u.userId!}>
                    {u.nombre}
                  </option>
                ))}
            </select>
          )}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncCommissions}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar Proyectos
            </button>
            <button
              type="button"
              onClick={() =>
                setCommModal({
                  personType: 'USER',
                  projectId: projects[0]?.id ?? '',
                  userId: '',
                  personName: '',
                  roleLabel: 'Vendedor',
                  commissionPct: 5,
                  baseAmount: '',
                  paidAmount: '0',
                  exchangeRate: String(commissionsData?.defaultUsdRate ?? ''),
                  status: 'PENDIENTE',
                  notes: '',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2295c4]"
            >
              <Plus className="h-3.5 w-3.5" />
              Asignar Comisión
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando comisiones...
        </div>
      ) : !commissionsData || commissionsData.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No hay comisiones registradas con estos filtros.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Proyecto / Cliente</th>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3 text-right">Base Referencia</th>
                <th className="px-4 py-3 text-center">%</th>
                <th className="px-4 py-3 text-right">Comisión</th>
                <th className="px-4 py-3 text-right">Pagado</th>
                <th className="px-4 py-3 text-center">Estado</th>
                {isAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {commissionsData.items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <Link
                      to={`/projects/${c.project.id}`}
                      className="font-mono font-bold text-[#29A8DC] hover:underline"
                    >
                      {c.project.code}
                    </Link>
                    <div className="font-semibold text-[#112240]">{c.project.name}</div>
                    <div className="text-[11px] text-slate-400">{c.project.client.nombre}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#112240]">
                      {c.user?.nombre || c.personName || 'Sin nombre'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {c.roleLabel || c.user?.role || 'Externo'}
                    </div>
                  </td>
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
                        ≈ {formatMoney(c.commissionAmountArs, 'ARS')} (TC ${c.effectiveExchangeRate}
                        )
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    <div>{formatMoney(c.paidAmount, c.currency)}</div>
                    {c.currency === 'USD' && c.paidAmountArs !== undefined && c.paidAmount > 0 && (
                      <div className="text-[10px] text-slate-400">
                        ≈ {formatMoney(c.paidAmountArs, 'ARS')}
                      </div>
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
                            onClick={() => handleQuickPayCommission(c.id)}
                            className="rounded bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Pagada
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setCommModal({
                              id: c.id,
                              personType: c.userId ? 'USER' : 'EXTERNAL',
                              projectId: c.projectId,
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
                          onClick={() => handleDeleteCommission(c)}
                          className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CommissionFormModal
        modal={commModal}
        projects={projects}
        allUsers={allUsers}
        onChange={setCommModal}
        onClose={() => setCommModal(null)}
        onSaved={loadCommissions}
        onError={onError}
      />
    </div>
  );
}
