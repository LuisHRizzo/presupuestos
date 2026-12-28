import http from 'node:http';

const ID_PATTERN = /^[a-f0-9]{16,64}$/;
const DEFAULT_SOCKET_PATH = '/run/presupuestos-updater/updater.sock';

export function isWebUpdaterEnabled() {
  return process.env.WEB_UPDATER_ENABLED === 'true';
}

export class UpdaterError extends Error {
  constructor(message, status = 500, code = 'UPDATER_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function requestUnixSocket({ socketPath, method, path, body, timeoutMs = 8000 }) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      {
        socketPath,
        path,
        method,
        timeout: timeoutMs,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        const chunks = [];
        let totalBytes = 0;
        res.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes <= 65536) chunks.push(chunk);
        });
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed;
          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch {
            parsed = { error: 'Respuesta inválida del agente de actualización.' };
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(
              new UpdaterError(
                parsed?.error || 'Error en el agente de actualización.',
                res.statusCode || 500,
                parsed?.code || 'AGENT_ERROR',
              ),
            );
          }
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(
        new UpdaterError('Tiempo de espera agotado al contactar el agente.', 503, 'AGENT_TIMEOUT'),
      );
    });

    req.on('error', (err) => {
      if (err instanceof UpdaterError) {
        reject(err);
        return;
      }
      if (['ENOENT', 'ECONNREFUSED', 'EACCES', 'ENOTSOCK'].includes(err?.code)) {
        reject(
          new UpdaterError(
            'El agente de actualización no está disponible.',
            503,
            'AGENT_UNAVAILABLE',
          ),
        );
        return;
      }
      reject(new UpdaterError('Error de comunicación con el agente.', 503, 'AGENT_UNAVAILABLE'));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

export function createUpdaterClient({
  socketPath = process.env.UPDATER_SOCKET_PATH || DEFAULT_SOCKET_PATH,
  timeoutMs = 8000,
} = {}) {
  return {
    getStatus() {
      return requestUnixSocket({ socketPath, method: 'GET', path: '/status', timeoutMs });
    },
    getJob(jobId) {
      if (!ID_PATTERN.test(String(jobId || ''))) {
        throw new UpdaterError('Identificador de trabajo inválido.', 400, 'INVALID_JOB_ID');
      }
      return requestUnixSocket({
        socketPath,
        method: 'GET',
        path: `/jobs/${jobId}`,
        timeoutMs,
      });
    },
    startCheck({ requestedBy, auditId }) {
      return requestUnixSocket({
        socketPath,
        method: 'POST',
        path: '/check',
        body: { requestedBy, auditId },
        timeoutMs,
      });
    },
    startApply({ candidateId, idempotencyKey, requestedBy, auditId }) {
      if (!ID_PATTERN.test(String(candidateId || ''))) {
        throw new UpdaterError('Identificador de candidato inválido.', 400, 'INVALID_CANDIDATE_ID');
      }
      return requestUnixSocket({
        socketPath,
        method: 'POST',
        path: '/apply',
        body: { candidateId, idempotencyKey, requestedBy, auditId },
        timeoutMs,
      });
    },
  };
}

export const updaterClient = createUpdaterClient();
