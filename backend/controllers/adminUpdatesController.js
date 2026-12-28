import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { logAudit } from '../lib/audit.js';
import prisma from '../lib/prisma.js';
import { UpdaterError, isWebUpdaterEnabled, updaterClient } from '../services/updaterClient.js';

const ID_PATTERN = /^[a-f0-9]{16,64}$/;
const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

const applySchema = z.object({
  candidateId: z.string().trim().regex(ID_PATTERN, 'Identificador de candidato inválido.'),
  password: z.string().min(1, 'Ingresá tu contraseña para confirmar la actualización.'),
});

function sanitizeJobPublic(job) {
  if (!job || typeof job !== 'object') return null;
  return {
    jobId: job.jobId,
    auditId: job.auditId ?? null,
    action: job.action,
    status: job.status,
    stage: job.stage,
    message: job.message,
    previousVersion: job.previousVersion ?? null,
    targetVersion: job.targetVersion ?? null,
    candidateId: job.candidateId ?? null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    finishedAt: job.finishedAt ?? null,
  };
}

function sanitizeStatusPublic(status) {
  return {
    enabled: true,
    environment: 'DEV',
    stateCode: status?.stateCode || 'UP_TO_DATE',
    installedVersion: status?.installedVersion ?? null,
    availableCandidate: status?.availableCandidate ?? null,
    lastCheckedAt: status?.lastCheckedAt ?? null,
    lastResult: status?.lastResult
      ? {
          status: status.lastResult.status,
          action: status.lastResult.action,
          message: status.lastResult.message,
          at: status.lastResult.at,
        }
      : null,
    activeJob: sanitizeJobPublic(status?.activeJob),
    lastJob: sanitizeJobPublic(status?.lastJob),
  };
}

function handleUpdaterError(res, err) {
  if (err instanceof UpdaterError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  return res.status(503).json({
    error: 'El agente de actualización no está disponible.',
    code: 'AGENT_UNAVAILABLE',
  });
}

async function defaultGetAdminPasswordHash(userId) {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true, activo: true, role: true },
  });
  if (!row || !row.activo || row.role !== 'ADMIN') return null;
  return row.password;
}

export function createAdminUpdatesHandlers({
  client = updaterClient,
  auditLogger = logAudit,
  isEnabledFn = isWebUpdaterEnabled,
  bcryptCompare = bcrypt.compare,
  getAdminPasswordHash = defaultGetAdminPasswordHash,
} = {}) {
  const reconciledJobs = new Set();

  async function reconcileJobResult(req, job) {
    if (!job || !['SUCCEEDED', 'FAILED', 'NEEDS_REVIEW'].includes(job.status)) return;
    const key = `${job.jobId}:${job.status}`;
    if (reconciledJobs.has(key)) return;
    reconciledJobs.add(key);

    const action =
      job.status === 'SUCCEEDED'
        ? 'UPDATE_COMPLETED'
        : job.status === 'NEEDS_REVIEW'
          ? 'UPDATE_NEEDS_REVIEW'
          : 'UPDATE_FAILED';

    await auditLogger(req, {
      action,
      entityType: 'SYSTEM_UPDATE',
      entityLabel: job.auditId || job.jobId,
      summary: `${job.action === 'apply' ? 'Actualización DEV' : 'Consulta DEV'} (${job.status}): ${
        job.message || job.status
      }`,
      changes: {
        jobId: job.jobId,
        action: job.action,
        previousVersion: job.previousVersion ?? null,
        targetVersion: job.targetVersion ?? null,
        status: job.status,
      },
    });
  }

  function ensureEnabled(res) {
    if (!isEnabledFn()) {
      res.status(503).json({
        error: 'Actualización web desactivada en este entorno.',
        code: 'UPDATER_DISABLED',
      });
      return false;
    }
    return true;
  }

  async function getUpdateStatus(req, res) {
    if (!ensureEnabled(res)) return;
    try {
      const status = await client.getStatus();
      await reconcileJobResult(req, status?.activeJob || status?.lastJob);
      res.json(sanitizeStatusPublic(status));
    } catch (err) {
      handleUpdaterError(res, err);
    }
  }

  async function getUpdateJob(req, res) {
    if (!ensureEnabled(res)) return;
    const jobId = String(req.params.jobId || '').trim();
    if (!ID_PATTERN.test(jobId)) {
      return res
        .status(400)
        .json({ error: 'Identificador de trabajo inválido.', code: 'INVALID_JOB_ID' });
    }
    try {
      const job = await client.getJob(jobId);
      await reconcileJobResult(req, job);
      res.json(sanitizeJobPublic(job));
    } catch (err) {
      handleUpdaterError(res, err);
    }
  }

  async function startUpdateCheck(req, res) {
    if (!ensureEnabled(res)) return;
    const auditId = crypto.randomUUID();
    try {
      const result = await client.startCheck({
        requestedBy: {
          id: req.adminUser.id,
          email: req.adminUser.email,
          nombre: req.adminUser.nombre,
        },
        auditId,
      });

      await auditLogger(req, {
        action: 'UPDATE_CHECK',
        entityType: 'SYSTEM_UPDATE',
        entityLabel: auditId,
        summary: `${req.adminUser.nombre} inició consulta de actualizaciones en Desarrollo`,
        changes: { jobId: result.jobId, auditId },
      });

      res.status(202).json({ jobId: result.jobId, status: result.status, auditId });
    } catch (err) {
      await auditLogger(req, {
        action: 'UPDATE_REJECTED',
        entityType: 'SYSTEM_UPDATE',
        entityLabel: auditId,
        summary: `${req.adminUser.nombre} no pudo iniciar consulta DEV (${err?.code || 'ERROR'})`,
      });
      handleUpdaterError(res, err);
    }
  }

  async function startUpdateApply(req, res) {
    if (!ensureEnabled(res)) return;

    const parsed = applySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const rawIdempotencyKey = String(
      req.headers?.['idempotency-key'] || req.body?.idempotencyKey || '',
    ).trim();
    if (!IDEMPOTENCY_PATTERN.test(rawIdempotencyKey)) {
      return res.status(400).json({
        error: 'Se requiere una clave Idempotency-Key válida.',
        code: 'MISSING_IDEMPOTENCY_KEY',
      });
    }

    const auditId = crypto.randomUUID();
    const passwordHash = await getAdminPasswordHash(req.adminUser.id);
    const passwordOk = passwordHash
      ? await bcryptCompare(parsed.data.password, passwordHash)
      : false;
    if (!passwordOk) {
      await auditLogger(req, {
        action: 'UPDATE_REJECTED',
        entityType: 'SYSTEM_UPDATE',
        entityLabel: auditId,
        summary: `${req.adminUser.nombre} falló reautenticación al intentar actualizar Desarrollo`,
        changes: { candidateId: parsed.data.candidateId, reason: 'REAUTH_FAILED', auditId },
      });
      return res.status(403).json({
        error: 'Contraseña incorrecta. Reautenticación requerida para actualizar.',
        code: 'REAUTH_FAILED',
      });
    }

    try {
      const result = await client.startApply({
        candidateId: parsed.data.candidateId,
        idempotencyKey: rawIdempotencyKey,
        requestedBy: {
          id: req.adminUser.id,
          email: req.adminUser.email,
          nombre: req.adminUser.nombre,
        },
        auditId,
      });

      await auditLogger(req, {
        action: 'UPDATE_APPLY',
        entityType: 'SYSTEM_UPDATE',
        entityLabel: auditId,
        summary: `${req.adminUser.nombre} aprobó actualización de Desarrollo (${result.previousVersion || 'actual'} -> ${result.targetVersion || parsed.data.candidateId})`,
        changes: {
          jobId: result.jobId,
          candidateId: parsed.data.candidateId,
          previousVersion: result.previousVersion ?? null,
          targetVersion: result.targetVersion ?? null,
          auditId,
        },
      });

      res.status(202).json({
        jobId: result.jobId,
        status: result.status,
        previousVersion: result.previousVersion ?? null,
        targetVersion: result.targetVersion ?? null,
        deduplicated: Boolean(result.deduplicated),
        auditId,
      });
    } catch (err) {
      await auditLogger(req, {
        action: 'UPDATE_REJECTED',
        entityType: 'SYSTEM_UPDATE',
        entityLabel: auditId,
        summary: `${req.adminUser.nombre} recibió rechazo al aplicar actualización DEV (${err?.code || 'ERROR'})`,
        changes: { candidateId: parsed.data.candidateId, code: err?.code || 'ERROR', auditId },
      });
      handleUpdaterError(res, err);
    }
  }

  return {
    getUpdateStatus,
    getUpdateJob,
    startUpdateCheck,
    startUpdateApply,
  };
}

const defaultHandlers = createAdminUpdatesHandlers();
export const { getUpdateStatus, getUpdateJob, startUpdateCheck, startUpdateApply } =
  defaultHandlers;
