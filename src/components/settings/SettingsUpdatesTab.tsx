import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Rocket, Server, ShieldAlert } from 'lucide-react';
import { ApiError, api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { UpdateJob, UpdateStatusResponse } from '../../types/updates';
import { UpdateConfirmModal } from './UpdateConfirmModal';

const STAGE_LABELS: Record<string, string> = {
  QUEUED: 'En cola',
  CHECKING: 'Consultando GitLab',
  PULLING: 'Descargando imágenes',
  BACKING_UP: 'Respaldando base y archivos',
  APPLYING: 'Recreando contenedores',
  VERIFYING: 'Verificando salud',
  COMPLETED: 'Completado',
  FAILED: 'Error',
};

const MAX_POLL_WAIT_MS = 4 * 60 * 1000;

export function SettingsUpdatesTab() {
  const [statusData, setStatusData] = useState<UpdateStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [disabledOrUnavailable, setDisabledOrUnavailable] = useState<string>('');
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState('');
  const [reconnecting, setReconnecting] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(false);
  const [activeJob, setActiveJob] = useState<UpdateJob | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [applySucceeded, setApplySucceeded] = useState(false);

  const pollTimerRef = useRef<number | null>(null);
  const pollStartRef = useRef<number>(0);
  const backoffRef = useRef<number>(5000);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get<UpdateStatusResponse>('/api/admin/updates/status');
      setStatusData(res);
      setDisabledOrUnavailable('');
      if (res.activeJob) {
        setActiveJob(res.activeJob);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setDisabledOrUnavailable(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Error consultando estado de actualización.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    return () => stopPolling();
  }, [loadStatus, stopPolling]);

  const schedulePoll = useCallback(
    (jobId: string, delayMs: number) => {
      stopPolling();
      pollTimerRef.current = window.setTimeout(async () => {
        if (Date.now() - pollStartRef.current > MAX_POLL_WAIT_MS) {
          setReconnecting(false);
          setPendingVerification(true);
          return;
        }
        try {
          const job = await api.get<UpdateJob>(`/api/admin/updates/jobs/${jobId}`);
          setReconnecting(false);
          setPendingVerification(false);
          backoffRef.current = 5000;
          setActiveJob(job);

          if (job.status === 'SUCCEEDED' || job.status === 'FAILED') {
            if (job.action === 'apply' && job.status === 'SUCCEEDED') {
              setApplySucceeded(true);
            }
            await loadStatus();
            return;
          }
          schedulePoll(jobId, 5000);
        } catch (err) {
          const isTransient =
            !(err instanceof ApiError) ||
            err.status === 502 ||
            err.status === 503 ||
            err.status === 504;
          if (isTransient) {
            setReconnecting(true);
            backoffRef.current = Math.min(backoffRef.current + 3000, 15000);
            schedulePoll(jobId, backoffRef.current);
          } else {
            setError(err.message);
          }
        }
      }, delayMs);
    },
    [loadStatus, stopPolling],
  );

  const activeJobId = activeJob?.jobId;
  const activeJobStatus = activeJob?.status;

  useEffect(() => {
    if (activeJobId && (activeJobStatus === 'QUEUED' || activeJobStatus === 'RUNNING')) {
      if (!pollStartRef.current) pollStartRef.current = Date.now();
      schedulePoll(activeJobId, 5000);
    }
    return () => stopPolling();
  }, [activeJobId, activeJobStatus, schedulePoll, stopPolling]);

  const handleCheck = async () => {
    setActionBusy(true);
    setError('');
    setPendingVerification(false);
    setApplySucceeded(false);
    try {
      const res = await api.post<{ jobId: string }>('/api/admin/updates/check', {});
      pollStartRef.current = Date.now();
      backoffRef.current = 5000;
      const job = await api.get<UpdateJob>(`/api/admin/updates/jobs/${res.jobId}`);
      setActiveJob(job);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error iniciando consulta de actualización.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleApplyConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = statusData?.availableCandidate;
    if (!candidate || !confirmPassword.trim()) return;

    setActionBusy(true);
    setError('');
    setPendingVerification(false);
    setApplySucceeded(false);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `upd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const res = await fetch('/api/admin/updates/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
          ...(localStorage.getItem('iotec_token')
            ? { Authorization: `Bearer ${localStorage.getItem('iotec_token')}` }
            : {}),
        },
        body: JSON.stringify({
          candidateId: candidate.candidateId,
          password: confirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(data?.error || 'Error iniciando actualización.', res.status);
      }

      setShowConfirmModal(false);
      setConfirmPassword('');
      pollStartRef.current = Date.now();
      backoffRef.current = 5000;
      const job = await api.get<UpdateJob>(`/api/admin/updates/jobs/${data.jobId}`);
      setActiveJob(job);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la actualización.');
    } finally {
      setActionBusy(false);
    }
  };

  const candidate = statusData?.availableCandidate;
  const isJobRunning = Boolean(
    activeJob && (activeJob.status === 'QUEUED' || activeJob.status === 'RUNNING'),
  );
  const canApply = Boolean(
    !disabledOrUnavailable &&
    candidate &&
    candidate.hasChanges &&
    !candidate.expired &&
    !isJobRunning &&
    !actionBusy,
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <Server className="h-5 w-5 text-[#29A8DC]" />
              <h2 className="text-lg font-bold text-[#112240]">
                Actualizaciones — Entorno de Desarrollo
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Consulta y aplica imágenes verificadas de la rama{' '}
              <span className="font-mono">develop</span> con respaldo previo automático.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading || actionBusy || isJobRunning || Boolean(disabledOrUnavailable)}
              onClick={handleCheck}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${actionBusy && !isJobRunning ? 'animate-spin' : ''}`}
              />
              Buscar actualizaciones
            </button>
            <button
              type="button"
              disabled={!canApply}
              onClick={() => {
                setError('');
                setConfirmPassword('');
                setShowConfirmModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00a3e0] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#008ec4] disabled:opacity-50"
            >
              <Rocket className="h-3.5 w-3.5" />
              Actualizar ahora
            </button>
          </div>
        </div>

        {disabledOrUnavailable && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">{disabledOrUnavailable}</div>
              <div className="mt-0.5">
                Mientras el agente no esté activo, las actualizaciones se ejecutan manualmente por
                SSH con <span className="font-mono">./actualizar.sh</span>.
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {reconnecting && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-medium text-[#0C3A5E]">
            <Loader2 className="h-4 w-4 animate-spin text-[#29A8DC]" />
            Reconectando con el servidor mientras se reinician los contenedores...
          </div>
        )}

        {pendingVerification && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>
              Resultado pendiente de verificar. Si el sitio no responde, revisá el estado por SSH en{' '}
              <span className="font-mono">/opt/iotek/presupuestos</span>.
            </span>
            <button
              type="button"
              onClick={loadStatus}
              className="rounded border border-amber-300 bg-white px-2.5 py-1 font-semibold hover:bg-amber-100"
            >
              Reintentar
            </button>
          </div>
        )}

        {applySucceeded && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              Actualización completada. Recargá la página para usar la nueva versión web.
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
            >
              Recargar web
            </button>
          </div>
        )}

        {activeJob && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2 font-semibold text-[#112240]">
              <span className="inline-flex items-center gap-1.5">
                {isJobRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#29A8DC]" />}
                Etapa: {STAGE_LABELS[activeJob.stage] || activeJob.stage}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {formatDate(activeJob.updatedAt)}
              </span>
            </div>
            <div className="mt-1 text-slate-600">{activeJob.message}</div>
          </div>
        )}

        {!disabledOrUnavailable && statusData && (
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                Versión instalada
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-[#112240]">
                {statusData.installedVersion?.label || 'Sin datos'}
              </div>
              {statusData.installedVersion && (
                <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-500">
                  <div>BE: {statusData.installedVersion.backendDigestShort}</div>
                  <div>FE: {statusData.installedVersion.frontendDigestShort}</div>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                Disponible en develop
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-[#112240]">
                {candidate
                  ? candidate.expired
                    ? `${candidate.label} (expirada, volvé a consultar)`
                    : candidate.label
                  : 'Sin cambios pendientes'}
              </div>
              {candidate && !candidate.expired && (
                <div className="mt-1 space-y-0.5 font-mono text-[11px] text-slate-500">
                  <div>BE: {candidate.backendDigestShort}</div>
                  <div>FE: {candidate.frontendDigestShort}</div>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                Última consulta / resultado
              </div>
              <div className="mt-1 text-xs text-slate-700">
                {statusData.lastCheckedAt
                  ? formatDate(statusData.lastCheckedAt)
                  : 'Nunca consultado'}
              </div>
              {statusData.lastResult && (
                <div
                  className={`mt-1 text-[11px] font-medium ${
                    statusData.lastResult.status === 'SUCCEEDED'
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {statusData.lastResult.message}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showConfirmModal && candidate && (
        <UpdateConfirmModal
          candidate={candidate}
          password={confirmPassword}
          actionBusy={actionBusy}
          onChangePassword={setConfirmPassword}
          onCancel={() => setShowConfirmModal(false)}
          onSubmit={handleApplyConfirm}
        />
      )}
    </div>
  );
}
