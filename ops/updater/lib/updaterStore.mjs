import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  IDEMPOTENCY_PATTERN,
  ID_PATTERN,
  IMAGE_DIGEST_RE,
  StoreCorruptionError,
  atomicWriteJson,
  readJsonStrict,
  shortDigest,
  validateReleaseEnvContent,
} from './storeFs.mjs';

export {
  IDEMPOTENCY_PATTERN,
  ID_PATTERN,
  IMAGE_DIGEST_RE,
  StoreCorruptionError,
  atomicWriteJson,
  readJsonStrict,
  shortDigest,
  validateReleaseEnvContent,
};

const DEFAULT_TTL_MS = 15 * 60 * 1000;
const STALE_QUEUED_MS = 90 * 1000;
const STALE_RUNNING_MS = 15 * 60 * 1000;
const MAX_STORED_ITEMS = 30;

/**
 * Almacén dividido por escritor único:
 * - agent/: escrito únicamente por presupuestos-updater (inbox, idempotency, accepted)
 * - public/: escrito únicamente por root (executor), leído por el agente (0640 root:presupuestos-updater)
 * - exec/: privado de root (0700), candidatos congelados y solicitudes reclamadas
 */
export function createUpdaterStore({
  stateDir = '/var/lib/presupuestos-updater',
  candidateTtlMs = DEFAULT_TTL_MS,
  nowFn = () => Date.now(),
  publicGid = null,
} = {}) {
  const agentDir = path.join(stateDir, 'agent');
  const inboxDir = path.join(agentDir, 'inbox');
  const idempotencyFile = path.join(agentDir, 'idempotency.json');
  const acceptedFile = path.join(agentDir, 'accepted.json');

  const publicDir = path.join(stateDir, 'public');
  const publicStatusFile = path.join(publicDir, 'status.json');
  const publicJobsDir = path.join(publicDir, 'jobs');

  const execDir = path.join(stateDir, 'exec');
  const execCandidatesDir = path.join(execDir, 'candidates');

  function ensureAgentDirs() {
    for (const d of [agentDir, inboxDir]) {
      fs.mkdirSync(d, { recursive: true, mode: 0o750 });
    }
  }

  function ensurePublicDirs() {
    for (const d of [publicDir, publicJobsDir]) {
      fs.mkdirSync(d, { recursive: true, mode: 0o750 });
    }
  }

  function loadPublicStatus() {
    return (
      readJsonStrict(publicStatusFile, null) || {
        environment: 'DEV',
        stateCode: 'UP_TO_DATE',
        installedVersion: null,
        availableCandidate: null,
        lastCheckedAt: null,
        lastResult: null,
        activeJobId: null,
        lastJobId: null,
      }
    );
  }

  function savePublicStatus(status) {
    ensurePublicDirs();
    atomicWriteJson(publicStatusFile, status, { mode: 0o640, gid: publicGid });
  }

  function getPublicJob(jobId) {
    if (!ID_PATTERN.test(String(jobId || ''))) return null;
    const pubJob = readJsonStrict(path.join(publicJobsDir, `${jobId}.json`), null);
    if (pubJob) return reconcileJobIfStale(pubJob);

    const accepted = readJsonStrict(acceptedFile, null);
    if (accepted && accepted.jobId === jobId) {
      return reconcileJobIfStale(accepted);
    }
    return null;
  }

  function savePublicJob(job) {
    ensurePublicDirs();
    atomicWriteJson(path.join(publicJobsDir, `${job.jobId}.json`), job, {
      mode: 0o640,
      gid: publicGid,
    });
  }

  function reconcileJobIfStale(job) {
    if (!job) return null;
    const updatedMs = Date.parse(job.updatedAt || job.createdAt || '');
    if (!Number.isFinite(updatedMs)) return job;
    const ageMs = nowFn() - updatedMs;
    if (job.status === 'QUEUED' && ageMs > STALE_QUEUED_MS) {
      return {
        ...job,
        status: 'NEEDS_REVIEW',
        stage: 'FAILED',
        message: 'La solicitud no inició a tiempo en el host. Requiere revisión por SSH.',
      };
    }
    if (job.status === 'RUNNING' && ageMs > STALE_RUNNING_MS) {
      return {
        ...job,
        status: 'NEEDS_REVIEW',
        stage: 'FAILED',
        message:
          'La operación excedió el tiempo máximo sin confirmar cierre. Requiere revisión por SSH.',
      };
    }
    return job;
  }

  function getStatus() {
    const status = loadPublicStatus();
    const accepted = readJsonStrict(acceptedFile, null);
    let activeJob = status.activeJobId ? getPublicJob(status.activeJobId) : null;
    if (
      !activeJob &&
      accepted &&
      ['QUEUED', 'RUNNING'].includes(accepted.status) &&
      (!status.lastJobId || status.lastJobId !== accepted.jobId)
    ) {
      activeJob = reconcileJobIfStale(accepted);
    }
    const lastJob = status.lastJobId ? getPublicJob(status.lastJobId) : activeJob;

    let stateCode = status.stateCode || 'UP_TO_DATE';
    if (activeJob?.status === 'NEEDS_REVIEW' || lastJob?.status === 'NEEDS_REVIEW') {
      stateCode = 'NEEDS_REVIEW';
    }

    let candidate = status.availableCandidate;
    if (candidate && candidate.expiresAt && nowFn() > Date.parse(candidate.expiresAt)) {
      candidate = { ...candidate, expired: true };
    }

    return {
      environment: 'DEV',
      stateCode,
      installedVersion: status.installedVersion,
      availableCandidate: candidate,
      lastCheckedAt: status.lastCheckedAt,
      lastResult: status.lastResult,
      activeJob: activeJob && ['QUEUED', 'RUNNING'].includes(activeJob.status) ? activeJob : null,
      lastJob,
    };
  }

  function hasPendingInboxRequest() {
    ensureAgentDirs();
    return fs.readdirSync(inboxDir).some((name) => name.endsWith('.json'));
  }

  function isPending(jobId) {
    return ID_PATTERN.test(jobId) && fs.existsSync(path.join(inboxDir, `${jobId}.json`));
  }

  function cancelPending(job) {
    if (!ID_PATTERN.test(job.jobId)) throw new Error('Invalid job ID');
    try {
      fs.unlinkSync(path.join(inboxDir, `${job.jobId}.json`));
    } catch (err) {
      if (err.code === 'ENOENT') return false;
      throw err;
    }
    const now = new Date(nowFn()).toISOString();
    atomicWriteJson(acceptedFile, {
      ...job,
      status: 'FAILED',
      stage: 'FAILED',
      message: 'No se pudo iniciar el servicio ejecutor.',
      updatedAt: now,
      finishedAt: now,
    });
    return true;
  }

  function createCheckJob({ requestedBy, auditId }) {
    ensureAgentDirs();
    const userId = Number(requestedBy?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return { status: 400, code: 'INVALID_USER', error: 'Administrador solicitante inválido.' };
    }

    const current = getStatus();
    if (current.activeJob || hasPendingInboxRequest()) {
      return {
        status: 409,
        code: 'JOB_IN_PROGRESS',
        error: 'Ya hay una operación de actualización en curso.',
        activeJobId: current.activeJob?.jobId || null,
      };
    }

    const jobId = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date(nowFn()).toISOString();
    const job = {
      jobId,
      auditId: String(auditId || jobId),
      action: 'check',
      status: 'QUEUED',
      stage: 'QUEUED',
      message: 'Consulta aceptada, esperando inicio del ejecutor...',
      previousVersion: current.installedVersion?.label || null,
      targetVersion: null,
      candidateId: null,
      requestedBy: { id: userId, email: String(requestedBy?.email || '') },
      createdAt: nowIso,
      updatedAt: nowIso,
      finishedAt: null,
    };

    atomicWriteJson(acceptedFile, job, { mode: 0o640 });
    atomicWriteJson(
      path.join(inboxDir, `${jobId}.json`),
      {
        jobId,
        auditId: job.auditId,
        action: 'check',
        candidateId: null,
        requestedById: userId,
        createdAt: nowIso,
      },
      { mode: 0o640 },
    );

    return { status: 202, job };
  }

  function createApplyJob({ candidateId, idempotencyKey, requestedBy, auditId }) {
    ensureAgentDirs();
    const userId = Number(requestedBy?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return { status: 400, code: 'INVALID_USER', error: 'Administrador solicitante inválido.' };
    }
    if (!ID_PATTERN.test(String(candidateId || ''))) {
      return {
        status: 400,
        code: 'INVALID_CANDIDATE_ID',
        error: 'Identificador de candidato inválido.',
      };
    }
    if (!IDEMPOTENCY_PATTERN.test(String(idempotencyKey || ''))) {
      return { status: 400, code: 'INVALID_IDEMPOTENCY', error: 'Clave de idempotencia inválida.' };
    }

    const idempMap = readJsonStrict(idempotencyFile, {});
    const existingIdemp = idempMap[idempotencyKey];
    if (existingIdemp) {
      if (
        existingIdemp.candidateId !== candidateId ||
        Number(existingIdemp.requestedById) !== userId ||
        existingIdemp.action !== 'apply'
      ) {
        return {
          status: 409,
          code: 'IDEMPOTENCY_CONFLICT',
          error: 'La clave de idempotencia ya fue usada con otros parámetros.',
        };
      }
      const existingJob = getPublicJob(existingIdemp.jobId);
      if (existingJob) {
        return { status: 202, deduplicated: true, job: existingJob };
      }
    }

    const current = getStatus();
    if (current.stateCode === 'NEEDS_REVIEW') {
      return {
        status: 409,
        code: 'NEEDS_REVIEW',
        error: 'Hay una actualización pendiente de revisión por SSH antes de continuar.',
      };
    }
    if (current.activeJob || hasPendingInboxRequest()) {
      return {
        status: 409,
        code: 'JOB_IN_PROGRESS',
        error: 'Ya hay una operación de actualización en curso.',
      };
    }

    const candidate = current.availableCandidate;
    if (!candidate || candidate.candidateId !== candidateId) {
      return {
        status: 409,
        code: 'CANDIDATE_CHANGED',
        error: 'La versión candidata ya no coincide con la última consulta. Volvé a buscar.',
      };
    }
    if (candidate.expired || nowFn() > Date.parse(candidate.expiresAt)) {
      return {
        status: 409,
        code: 'CANDIDATE_EXPIRED',
        error: 'La consulta de actualización venció. Volvé a buscar actualizaciones.',
      };
    }
    if (Number(candidate.requestedById) !== userId) {
      return {
        status: 409,
        code: 'CANDIDATE_USER_MISMATCH',
        error: 'La versión candidata fue consultada por otro administrador.',
      };
    }

    const jobId = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date(nowFn()).toISOString();
    const job = {
      jobId,
      auditId: String(auditId || jobId),
      action: 'apply',
      status: 'QUEUED',
      stage: 'QUEUED',
      message: 'Actualización aceptada, esperando inicio del ejecutor...',
      previousVersion: current.installedVersion?.label || null,
      targetVersion: candidate.label,
      candidateId,
      requestedBy: { id: userId, email: String(requestedBy?.email || '') },
      createdAt: nowIso,
      updatedAt: nowIso,
      finishedAt: null,
    };

    idempMap[idempotencyKey] = {
      jobId,
      candidateId,
      action: 'apply',
      requestedById: userId,
      createdAt: nowIso,
    };
    const keys = Object.keys(idempMap);
    if (keys.length > MAX_STORED_ITEMS) {
      for (const k of keys.slice(0, keys.length - MAX_STORED_ITEMS)) delete idempMap[k];
    }

    atomicWriteJson(idempotencyFile, idempMap, { mode: 0o640 });
    atomicWriteJson(acceptedFile, job, { mode: 0o640 });
    atomicWriteJson(
      path.join(inboxDir, `${jobId}.json`),
      {
        jobId,
        auditId: job.auditId,
        action: 'apply',
        candidateId,
        requestedById: userId,
        createdAt: nowIso,
      },
      { mode: 0o640 },
    );

    return { status: 202, deduplicated: false, job };
  }

  function registerExecCandidate({
    backendImage,
    frontendImage,
    commitSha = null,
    commitShort = null,
    pipelineId = null,
    imagesJobId = null,
    composeSha256 = null,
    installedAtCheck = null,
    requestedById,
  }) {
    const candidateId = crypto.randomBytes(16).toString('hex');
    const nowMs = nowFn();
    const expiresAt = new Date(nowMs + candidateTtlMs).toISOString();
    const label = commitShort
      ? `develop@${commitShort}${pipelineId ? ` (#${pipelineId})` : ''}`
      : `develop (${shortDigest(backendImage)})`;

    const candDir = path.join(execCandidatesDir, candidateId);
    fs.mkdirSync(candDir, { recursive: true, mode: 0o700 });
    const record = {
      candidateId,
      environment: 'DEV',
      branch: 'develop',
      label,
      commitSha,
      commitShort,
      pipelineId,
      imagesJobId,
      backendImage,
      frontendImage,
      backendDigestShort: shortDigest(backendImage),
      frontendDigestShort: shortDigest(frontendImage),
      composeSha256,
      installedAtCheck,
      requestedById: Number(requestedById),
      createdAt: new Date(nowMs).toISOString(),
      expiresAt,
      consumedAt: null,
    };
    atomicWriteJson(path.join(candDir, 'record.json'), record, { mode: 0o600 });
    return record;
  }

  return {
    isPending,
    cancelPending,
    getStatus,
    getJob: getPublicJob,
    loadPublicStatus,
    savePublicStatus,
    savePublicJob,
    createCheckJob,
    createApplyJob,
    registerExecCandidate,
    execCandidatesDir,
    publicJobsDir,
  };
}
