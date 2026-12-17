import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api, apiFetch } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { SecurityConfirmModal } from '../components/SecurityConfirmModal';
import type { AuditLogResponse, Role, TrashResponse } from '../types';

interface OwnerUser {
  id: number;
  nombre: string;
  role: Role;
}

const ACTION_BADGES: Record<string, { label: string; cls: string }> = {
  CREATE:        { label: 'Creación',      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  UPDATE:        { label: 'Edición',       cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  DELETE:        { label: 'Eliminación',   cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  STATUS_CHANGE: { label: 'Estado',        cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  APPROVE:       { label: 'Aprobación',    cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  PAYMENT:       { label: 'Cobro / Pago',  cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  RESTORE:       { label: 'Restauración',  cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  LOGIN:         { label: 'Inicio sesión', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  TEMPLATE:      { label: 'Plantilla',     cls: 'bg-purple-50 text-purple-700 border-purple-200' },
};

const ENTITY_LABELS: Record<string, string> = {
  QUOTE: 'Presupuesto',
  OPPORTUNITY: 'Oportunidad',
  PROJECT: 'Proyecto',
  TASK: 'Tarea',
  TIME_LOG: 'Horas',
  MATERIAL: 'Material',
  INVOICE: 'Factura',
  EXPENSE: 'Gasto s/Factura',
  SUBSCRIPTION: 'Abono',
  USER: 'Usuario',
  CONFIG: 'Configuración',
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AuditPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [tab, setTab] = useState<'audit' | 'trash'>('audit');
  const [trash, setTrash] = useState<TrashResponse | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<
    null | { kind: 'project' | 'invoice'; id: number; label: string }
  >(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  const [data, setData] = useState<AuditLogResponse | null>(null);
  const [users, setUsers] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Filtros
  const [q, setQ] = useState('');
  const [userId, setUserId] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const buildQueryString = useCallback(
    (includePage = true) => {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (userId) params.set('userId', userId);
      if (entityType) params.set('entityType', entityType);
      if (action) params.set('action', action);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (includePage) {
        params.set('page', String(page));
        params.set('pageSize', '40');
      }
      return params.toString();
    },
    [q, userId, entityType, action, from, to, page],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = buildQueryString(true);
      const res = await api.get<AuditLogResponse>(`/api/audit?${qs}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando auditoría');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    api
      .get<OwnerUser[]>('/api/opportunities/owners')
      .then(setUsers)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const loadTrash = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await api.get<TrashResponse>('/api/governance/trash');
      setTrash(res);
    } catch {
      // ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    if (tab === 'trash') loadTrash();
  }, [tab, loadTrash]);

  const handleRestore = async ({
    currentPassword,
    justification,
  }: {
    currentPassword: string;
    justification: string;
  }) => {
    if (!restoreTarget) return;
    setRestoring(true);
    setRestoreError('');
    try {
      const url =
        restoreTarget.kind === 'project'
          ? `/api/governance/projects/${restoreTarget.id}/restore`
          : `/api/governance/invoices/${restoreTarget.id}/restore`;
      await api.post(url, { currentPassword, justification });
      setRestoreTarget(null);
      await Promise.all([loadTrash(), load()]);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Error restaurando');
    } finally {
      setRestoring(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const qs = buildQueryString(false);
      const blob = await apiFetch<Blob>(`/api/audit/export${qs ? `?${qs}` : ''}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auditoria-iotek-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error exportando CSV');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[#112240]">Auditoría del Sistema</h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <Lock className="h-3 w-3" />
              Inmutable · Solo lectura
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Registro completo de autorizaciones, responsables, cambios y movimientos por usuario.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  tab === 'audit' ? 'bg-[#112240] text-white' : 'text-slate-600'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Auditoría
              </button>
              <button
                type="button"
                onClick={() => setTab('trash')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  tab === 'trash' ? 'bg-[#112240] text-white' : 'text-slate-600'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Papelera
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#112240] hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#29A8DC]" />
            Exportar CSV
          </button>
        </div>
      </div>

      {tab === 'trash' && isAdmin ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-[#112240]">
              Proyectos en Papelera ({trash?.projects.length ?? 0})
            </h2>
            <div className="mt-3 space-y-2">
              {!trash?.projects.length ? (
                <div className="text-xs text-slate-400">No hay proyectos eliminados.</div>
              ) : (
                trash.projects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#112240]">
                        {p.code} — {p.name}
                      </div>
                      <div className="text-slate-500">
                        {p.client.nombre} · Motivo: {p.deletionReason || '-'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreError('');
                        setRestoreTarget({ kind: 'project', id: p.id, label: p.code });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restaurar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-[#112240]">
              Facturas en Papelera ({trash?.invoices.length ?? 0})
            </h2>
            <div className="mt-3 space-y-2">
              {!trash?.invoices.length ? (
                <div className="text-xs text-slate-400">No hay facturas eliminadas.</div>
              ) : (
                trash.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#112240]">
                        {inv.number} ({inv.project.code}) · {formatMoney(inv.totalAmount, inv.currency)}
                      </div>
                      <div className="text-slate-500">
                        Eliminada: {formatDate(inv.deletedAt)} · Motivo: {inv.deletionReason || '-'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreError('');
                        setRestoreTarget({ kind: 'invoice', id: inv.id, label: inv.number });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restaurar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar acción, usuario o código..."
            className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm"
          />
        </div>

        <select
          value={userId}
          onChange={(e) => {
            setUserId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">Todos los usuarios</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>
              {u.nombre} ({u.role})
            </option>
          ))}
        </select>

        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">Todos los módulos</option>
          {Object.entries(ENTITY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">Todas las acciones</option>
          {Object.entries(ACTION_BADGES).map(([k, meta]) => (
            <option key={k} value={k}>
              {meta.label}
            </option>
          ))}
        </select>

        <div className="flex gap-1.5">
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            title="Desde"
            className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            title="Hasta"
            className="w-full rounded-lg border border-slate-200 px-2 py-2 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      {/* Tabla de auditoría */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Cargando registros...</div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            No hay eventos de auditoría con los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fecha / Hora</th>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3">Acción</th>
                  <th className="px-4 py-3">Módulo</th>
                  <th className="px-4 py-3">Detalle</th>
                  <th className="px-4 py-3 text-right">Cambios</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((item) => {
                  const act = ACTION_BADGES[item.action] || {
                    label: item.action,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  const isOpen = expandedId === item.id;
                  const hasChanges = item.changes && Object.keys(item.changes).length > 0;

                  return (
                    <React.Fragment key={item.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                          {formatDateTime(item.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-bold text-[#112240]">{item.userName}</div>
                          <div className="text-[10px] text-slate-400">{item.userRole}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${act.cls}`}
                          >
                            {act.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <div>{ENTITY_LABELS[item.entityType] || item.entityType}</div>
                          {item.projectId ? (
                            <Link
                              to={`/projects/${item.projectId}`}
                              className="font-mono text-[11px] text-[#29A8DC] hover:underline"
                            >
                              {item.entityLabel || `Proyecto #${item.projectId}`}
                            </Link>
                          ) : item.opportunityId ? (
                            <Link
                              to={`/pipeline?open=${item.opportunityId}`}
                              className="text-[11px] text-[#29A8DC] hover:underline"
                            >
                              {item.entityLabel || `Oportunidad #${item.opportunityId}`}
                            </Link>
                          ) : (
                            item.entityLabel && (
                              <div className="font-mono text-[11px] text-slate-400">
                                {item.entityLabel}
                              </div>
                            )
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#112240]">{item.summary}</td>
                        <td className="px-4 py-3 text-right">
                          {hasChanges && (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isOpen ? null : item.id)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                            >
                              Ver diff
                              {isOpen ? (
                                <ChevronUp className="h-3 w-3" />
                              ) : (
                                <ChevronDown className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </td>
                      </tr>

                      {isOpen && hasChanges && (
                        <tr className="bg-slate-50">
                          <td colSpan={6} className="px-6 py-3">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {Object.entries(item.changes!).map(([field, diff]) => (
                                <div
                                  key={field}
                                  className="rounded-lg border border-slate-200 bg-white p-2 text-xs"
                                >
                                  <div className="font-mono text-[10px] font-bold uppercase text-slate-400">
                                    {field}
                                  </div>
                                  <div className="mt-1 flex items-center gap-2">
                                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700 line-through">
                                      {String(diff.before ?? '—')}
                                    </span>
                                    <span className="text-slate-400">→</span>
                                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                                      {String(diff.after ?? '—')}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              Mostrando página {data.page} de {data.totalPages} ({data.total} eventos)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-slate-200 p-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-200 p-1.5 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      <SecurityConfirmModal
        open={Boolean(restoreTarget)}
        title={`Restaurar ${restoreTarget?.label || ''}`}
        description="El elemento volverá a estar activo en el sistema y la restauración quedará registrada en Auditoría."
        confirmLabel="Restaurar"
        variant="primary"
        loading={restoring}
        error={restoreError}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleRestore}
      />
    </div>
  );
}
