import { useCallback, useEffect, useState } from 'react';
import { Download, Lock, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { api, apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { SecurityConfirmModal } from '../components/SecurityConfirmModal';
import { AuditTrashView } from '../components/audit/AuditTrashView';
import { AuditLogTable } from '../components/audit/AuditLogTable';
import { ACTION_BADGES, ENTITY_LABELS } from '../components/audit/constants';
import type { AuditLogResponse, Role, TrashResponse } from '../types';

interface OwnerUser {
  id: number;
  nombre: string;
  role: Role;
}

export function AuditPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [tab, setTab] = useState<'audit' | 'trash'>('audit');
  const [trash, setTrash] = useState<TrashResponse | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<null | {
    kind: 'project' | 'invoice';
    id: number;
    label: string;
  }>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  const [data, setData] = useState<AuditLogResponse | null>(null);
  const [users, setUsers] = useState<OwnerUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
        <AuditTrashView
          trash={trash}
          onSelectRestore={(target) => {
            setRestoreError('');
            setRestoreTarget(target);
          }}
        />
      ) : (
        <>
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

          <AuditLogTable data={data} loading={loading} page={page} onChangePage={setPage} />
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
