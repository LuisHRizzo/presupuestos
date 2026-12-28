import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { ID_PATTERN, createUpdaterStore } from './lib/updaterStore.mjs';

const pExecFile = promisify(execFile);

const SOCKET_PATH = process.env.UPDATER_SOCKET_PATH || '/run/presupuestos-updater/updater.sock';
const STATE_DIR = process.env.UPDATER_STATE_DIR || '/var/lib/presupuestos-updater';
const EXEC_UNIT = 'presupuestos-updater-exec.service';
const MAX_BODY_BYTES = 8192;

const store = createUpdaterStore({ stateDir: STATE_DIR });

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function triggerExecutor() {
  await pExecFile('systemctl', ['start', '--no-block', EXEC_UNIT], { timeout: 5000 });
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/status') {
      return sendJson(res, 200, store.getStatus());
    }

    if (req.method === 'GET' && urlPath.startsWith('/jobs/')) {
      const jobId = urlPath.slice('/jobs/'.length);
      if (!ID_PATTERN.test(jobId)) {
        return sendJson(res, 400, { error: 'ID de trabajo inválido.', code: 'INVALID_JOB_ID' });
      }
      const job = store.getJob(jobId);
      if (!job) {
        return sendJson(res, 404, { error: 'Trabajo no encontrado.', code: 'JOB_NOT_FOUND' });
      }
      return sendJson(res, 200, job);
    }

    if (req.method === 'POST' && urlPath === '/check') {
      const body = await readJsonBody(req);
      const result = store.createCheckJob({
        requestedBy: body.requestedBy,
        auditId: body.auditId,
      });
      if (result.conflict) {
        return sendJson(res, 409, {
          error: result.error,
          code: 'JOB_IN_PROGRESS',
          jobId: result.activeJobId,
        });
      }
      try {
        await triggerExecutor();
      } catch {
        const failedJob = {
          ...result.job,
          status: 'FAILED',
          stage: 'FAILED',
          message: 'No se pudo iniciar el servicio ejecutor en el host.',
          finishedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        store.saveJob(failedJob);
        const st = store.loadState();
        st.activeJobId = null;
        st.lastResult = { status: 'FAILED', message: failedJob.message, at: failedJob.finishedAt };
        store.saveState(st);
        return sendJson(res, 503, { error: failedJob.message, code: 'EXECUTOR_UNAVAILABLE' });
      }
      return sendJson(res, 202, {
        jobId: result.job.jobId,
        status: result.job.status,
      });
    }

    if (req.method === 'POST' && urlPath === '/apply') {
      const body = await readJsonBody(req);
      const result = store.createApplyJob({
        candidateId: body.candidateId,
        idempotencyKey: body.idempotencyKey,
        requestedBy: body.requestedBy,
        auditId: body.auditId,
      });
      if (result.status !== 202) {
        return sendJson(res, result.status, {
          error: result.error,
          code: result.code || 'APPLY_REJECTED',
        });
      }
      if (!result.deduplicated) {
        try {
          await triggerExecutor();
        } catch {
          const failedJob = {
            ...result.job,
            status: 'FAILED',
            stage: 'FAILED',
            message: 'No se pudo iniciar el servicio ejecutor en el host.',
            finishedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          store.saveJob(failedJob);
          const st = store.loadState();
          st.activeJobId = null;
          st.lastResult = {
            status: 'FAILED',
            message: failedJob.message,
            at: failedJob.finishedAt,
          };
          store.saveState(st);
          return sendJson(res, 503, { error: failedJob.message, code: 'EXECUTOR_UNAVAILABLE' });
        }
      }
      return sendJson(res, 202, {
        jobId: result.job.jobId,
        status: result.job.status,
        previousVersion: result.job.previousVersion,
        targetVersion: result.job.targetVersion,
        deduplicated: result.deduplicated,
      });
    }

    return sendJson(res, 404, { error: 'Ruta no permitida.' });
  } catch (err) {
    if (err?.message === 'PAYLOAD_TOO_LARGE') {
      return sendJson(res, 413, { error: 'Solicitud demasiado grande.' });
    }
    if (err?.message === 'INVALID_JSON') {
      return sendJson(res, 400, { error: 'JSON inválido.' });
    }
    return sendJson(res, 500, { error: 'Error interno en el agente de actualización.' });
  }
});

fs.mkdirSync(path.dirname(SOCKET_PATH), { recursive: true });
if (fs.existsSync(SOCKET_PATH)) {
  fs.unlinkSync(SOCKET_PATH);
}

server.listen(SOCKET_PATH, () => {
  fs.chmodSync(SOCKET_PATH, 0o660);
  console.log(`presupuestos-updater-agent escuchando en ${SOCKET_PATH}`);
});

function shutdown() {
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
