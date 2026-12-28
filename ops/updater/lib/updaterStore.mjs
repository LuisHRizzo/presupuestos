import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ID_PATTERN = /^[a-f0-9]{16,64}$/;
export const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;
export const IMAGE_DIGEST_RE = {
  backend: /^gitregistry\.01lab\.org:9001\/iotek\/presupuestos\/backend@sha256:[0-9a-f]{64}$/,
  frontend: /^gitregistry\.01lab\.org:9001\/iotek\/presupuestos\/frontend@sha256:[0-9a-f]{64}$/,
};

const DEFAULT_TTL_MS = 15 * 60 * 1000;

export function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o640 });
  fs.renameSync(tmpPath, filePath);
}

export function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function validateReleaseEnvContent(raw) {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length !== 2)
    return { ok: false, error: 'release.env debe tener exactamente 2 líneas.' };

  const parsed = {};
  for (const line of lines) {
    const eq = line.indexOf('=');
    if (eq <= 0) return { ok: false, error: 'Formato inválido en release.env.' };
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (key === 'BACKEND_IMAGE' && IMAGE_DIGEST_RE.backend.test(val)) {
      parsed.backendImage = val;
    } else if (key === 'FRONTEND_IMAGE' && IMAGE_DIGEST_RE.frontend.test(val)) {
      parsed.frontendImage = val;
    } else {
      return { ok: false, error: `Referencia de imagen no autorizada: ${key}` };
    }
  }
  if (!parsed.backendImage || !parsed.frontendImage) {
    return { ok: false, error: 'Faltan imágenes backend o frontend en release.env.' };
  }
  return { ok: true, ...parsed };
}

export function shortDigest(imageRef) {
  const idx = String(imageRef || '').indexOf('@sha256:');
  if (idx === -1) return String(imageRef || '');
  return imageRef.slice(idx + 8, idx + 20);
}

export function createUpdaterStore({
  stateDir = '/var/lib/presupuestos-updater',
  candidateTtlMs = DEFAULT_TTL_MS,
  nowFn = () => Date.now(),
} = {}) {
  const stateFile = path.join(stateDir, 'state.json');
  const idempotencyFile = path.join(stateDir, 'idempotency.json');
  const jobsDir = path.join(stateDir, 'jobs');
  const candidatesDir = path.join(stateDir, 'candidates');
  const requestsDir = path.join(stateDir, 'requests');

  function ensureDirs() {
    for (const d of [stateDir, jobsDir, candidatesDir, requestsDir]) {
      fs.mkdirSync(d, { recursive: true });
    }
  }

  function loadState() {
    return (
      readJsonSafe(stateFile, null) || {
        environment: 'DEV',
        installedVersion: null,
        availableCandidate: null,
        lastCheckedAt: null,
        lastResult: null,
        activeJobId: null,
        lastJobId: null,
      }
    );
  }

  function saveState(state) {
    atomicWriteJson(stateFile, state);
  }

  function getJob(jobId) {
    if (!ID_PATTERN.test(String(jobId || ''))) return null;
    return readJsonSafe(path.join(jobsDir, `${jobId}.json`), null);
  }

  function saveJob(job) {
    atomicWriteJson(path.join(jobsDir, `${job.jobId}.json`), job);
  }

  function getCandidate(candidateId) {
    if (!ID_PATTERN.test(String(candidateId || ''))) return null;
    return readJsonSafe(path.join(candidatesDir, `${candidateId}.json`), null);
  }

  function saveCandidate(candidate) {
    atomicWriteJson(path.join(candidatesDir, `${candidate.candidateId}.json`), candidate);
  }

  function getStatus() {
    const state = loadState();
    const activeJob = state.activeJobId ? getJob(state.activeJobId) : null;
    const lastJob = state.lastJobId ? getJob(state.lastJobId) : null;

    let candidate = state.availableCandidate;
    if (candidate && candidate.expiresAt && nowFn() > Date.parse(candidate.expiresAt)) {
      candidate = { ...candidate, expired: true };
    }

    return {
      environment: 'DEV',
      installedVersion: state.installedVersion,
      availableCandidate: candidate,
      lastCheckedAt: state.lastCheckedAt,
      lastResult: state.lastResult,
      activeJob: activeJob && ['QUEUED', 'RUNNING'].includes(activeJob.status) ? activeJob : null,
      lastJob,
    };
  }

  function createCheckJob({ requestedBy, auditId }) {
    ensureDirs();
    const state = loadState();
    const currentActive = state.activeJobId ? getJob(state.activeJobId) : null;
    if (currentActive && ['QUEUED', 'RUNNING'].includes(currentActive.status)) {
      return {
        conflict: true,
        error: 'Ya hay una operación de actualización en curso.',
        activeJobId: currentActive.jobId,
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
      message: 'Consulta iniciada...',
      previousVersion: state.installedVersion?.label || null,
      targetVersion: null,
      candidateId: null,
      requestedBy: { id: requestedBy?.id, email: requestedBy?.email },
      createdAt: nowIso,
      updatedAt: nowIso,
      finishedAt: null,
    };

    saveJob(job);
    state.activeJobId = jobId;
    state.lastJobId = jobId;
    saveState(state);
    atomicWriteJson(path.join(requestsDir, 'pending.json'), {
      jobId,
      action: 'check',
      candidateId: null,
    });

    return { conflict: false, job };
  }

  function createApplyJob({ candidateId, idempotencyKey, requestedBy, auditId }) {
    ensureDirs();
    if (!ID_PATTERN.test(String(candidateId || ''))) {
      return { status: 400, error: 'Identificador de candidato inválido.' };
    }
    if (!IDEMPOTENCY_PATTERN.test(String(idempotencyKey || ''))) {
      return { status: 400, error: 'Clave de idempotencia inválida.' };
    }

    const idempMap = readJsonSafe(idempotencyFile, {});
    const existingIdemp = idempMap[idempotencyKey];
    if (existingIdemp && existingIdemp.candidateId === candidateId) {
      const existingJob = getJob(existingIdemp.jobId);
      if (existingJob) {
        return {
          status: 202,
          deduplicated: true,
          job: existingJob,
        };
      }
    }

    const state = loadState();
    const currentActive = state.activeJobId ? getJob(state.activeJobId) : null;
    if (currentActive && ['QUEUED', 'RUNNING'].includes(currentActive.status)) {
      return {
        status: 409,
        code: 'JOB_IN_PROGRESS',
        error: 'Ya hay una operación de actualización en curso.',
      };
    }

    const candidate = getCandidate(candidateId);
    if (!candidate) {
      return {
        status: 409,
        code: 'CANDIDATE_NOT_FOUND',
        error: 'La versión candidata ya no existe. Volvé a buscar actualizaciones.',
      };
    }
    if (candidate.consumedAt) {
      return {
        status: 409,
        code: 'CANDIDATE_CONSUMED',
        error: 'Esta actualización ya fue ejecutada. Consultá nuevamente.',
      };
    }
    if (nowFn() > Date.parse(candidate.expiresAt)) {
      return {
        status: 409,
        code: 'CANDIDATE_EXPIRED',
        error: 'La consulta de actualización venció. Volvé a buscar actualizaciones.',
      };
    }
    if (
      candidate.requestedById &&
      requestedBy?.id &&
      Number(candidate.requestedById) !== Number(requestedBy.id)
    ) {
      return {
        status: 409,
        code: 'CANDIDATE_USER_MISMATCH',
        error: 'La versión candidata fue consultada por otro administrador.',
      };
    }
    if (state.availableCandidate?.candidateId !== candidateId) {
      return {
        status: 409,
        code: 'CANDIDATE_CHANGED',
        error: 'Cambió la versión disponible. Volvé a buscar actualizaciones.',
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
      message: 'Actualización en cola para ejecutarse...',
      previousVersion: state.installedVersion?.label || null,
      targetVersion: candidate.label,
      candidateId,
      requestedBy: { id: requestedBy?.id, email: requestedBy?.email },
      createdAt: nowIso,
      updatedAt: nowIso,
      finishedAt: null,
    };

    candidate.consumedAt = nowIso;
    saveCandidate(candidate);
    saveJob(job);
    state.activeJobId = jobId;
    state.lastJobId = jobId;
    saveState(state);

    idempMap[idempotencyKey] = { jobId, candidateId, createdAt: nowIso };
    atomicWriteJson(idempotencyFile, idempMap);
    atomicWriteJson(path.join(requestsDir, 'pending.json'), {
      jobId,
      action: 'apply',
      candidateId,
    });

    return { status: 202, deduplicated: false, job };
  }

  function registerCandidateFromCheck({
    backendImage,
    frontendImage,
    commitShort = null,
    pipelineId = null,
    hasChanges = true,
    requestedById = null,
    candidateDir = null,
  }) {
    ensureDirs();
    const candidateId = crypto.randomBytes(16).toString('hex');
    const nowMs = nowFn();
    const expiresAt = new Date(nowMs + candidateTtlMs).toISOString();
    const label = commitShort
      ? `develop@${commitShort}${pipelineId ? ` (#${pipelineId})` : ''}`
      : `develop (${shortDigest(backendImage)})`;

    const candidate = {
      candidateId,
      environment: 'DEV',
      branch: 'develop',
      label,
      commitShort,
      pipelineId,
      backendImage,
      frontendImage,
      backendDigestShort: shortDigest(backendImage),
      frontendDigestShort: shortDigest(frontendImage),
      hasChanges,
      requestedById,
      candidateDir,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt,
      consumedAt: null,
    };
    saveCandidate(candidate);
    return candidate;
  }

  return {
    getStatus,
    getJob,
    saveJob,
    getCandidate,
    loadState,
    saveState,
    createCheckJob,
    createApplyJob,
    registerCandidateFromCheck,
  };
}
