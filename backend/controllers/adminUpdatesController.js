import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { logAudit } from '../lib/audit.js';
import { UpdaterError, isWebUpdaterEnabled, updaterClient } from '../services/updaterClient.js';

const ID_PATTERN = /^[a-f0-9]{16,64}$/;
const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

const applySchema = z.object({
  candidateId: z.string().trim().regex(ID_PATTERN, 'Identificador de candidato inválido.'),
  password: z.string().min(1, 'Ingresá tu contraseña para confirmar la actualización.'),
});

function handleUpdaterError(res, err) {
  if (err instanceof UpdaterError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  return res.status(503).json({
    error: 'El agente de actualización no está disponible.',
    code: 'AGENT_UNAVAILABLE',
  });
}

export function createAdminUpdatesHandlers({
  client = updaterClient,
  auditLogger = logAudit,
  isEnabledFn = isWebUpdaterEnabled,
  bcryptCompare = bcrypt.compare,
} = {}) {
  const reconciledJobs = new Set();

  async function reconcileJobResult(req, job) {
    if (!job || (job.status !== 'SUCCEEDED' && job.status !== 'FAILED')) return;
    const key = `${job.jobId}:${job.status}`;
    if (reconciledJobs.has(key)) return;
    reconciledJobs.add(key);

    await auditLogger(req, {
      action: job.status === 'SUCCEEDED' ? 'UPDATE_COMPLETED' : 'UPDATE_FAILED',
      entityType: 'SYSTEM_UPDATE',
      entityLabel: job.auditId || job.jobId,
      summary: `${job.action === 'apply' ? 'Actualización DEV' : 'Consulta DEV'} ${
        job.status === 'SUCCEEDED' ? 'finalizada correctamente' : 'fallida'
      }: ${job.message || job.status}`,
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
      res.json({ enabled: true, ...status });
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
      res.json(job);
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

      res.status(202).json({ ...result, auditId });
    } catch (err) {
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
      req.headers['idempotency-key'] || req.body?.idempotencyKey || '',
    ).trim();
    if (!IDEMPOTENCY_PATTERN.test(rawIdempotencyKey)) {
      return res.status(400).json({
        error: 'Se requiere una clave Idempotency-Key válida.',
        code: 'MISSING_IDEMPOTENCY_KEY',
      });
    }

    const passwordOk = await bcryptCompare(parsed.data.password, req.adminUser.password);
    if (!passwordOk) {
      return res.status(403).json({
        error: 'Contraseña incorrecta. Reautenticación requerida para actualizar.',
        code: 'REAUTH_FAILED',
      });
    }

    const auditId = crypto.randomUUID();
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
        summary: `${req.adminUser.nombre} inició actualización de Desarrollo (${result.previousVersion || 'actual'} -> ${result.targetVersion || parsed.data.candidateId})`,
        changes: {
          jobId: result.jobId,
          candidateId: parsed.data.candidateId,
          previousVersion: result.previousVersion ?? null,
          targetVersion: result.targetVersion ?? null,
          auditId,
        },
      });

      res.status(202).json({ ...result, auditId });
    } catch (err) {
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
