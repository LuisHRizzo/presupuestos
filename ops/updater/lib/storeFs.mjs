import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ID_PATTERN = /^[a-f0-9]{16,64}$/;
export const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;
export const IMAGE_DIGEST_RE = {
  backend: /^gitregistry\.01lab\.org:9001\/iotek\/presupuestos\/backend@sha256:[0-9a-f]{64}$/,
  frontend: /^gitregistry\.01lab\.org:9001\/iotek\/presupuestos\/frontend@sha256:[0-9a-f]{64}$/,
};

export class StoreCorruptionError extends Error {
  constructor(message, filePath) {
    super(message);
    this.code = 'STORE_CORRUPT';
    this.filePath = filePath;
  }
}

export function atomicWriteJson(filePath, data, { mode = 0o640, gid = null } = {}) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode });
  fs.chmodSync(tmpPath, mode);
  if (gid !== null && typeof process.getuid === 'function' && process.getuid() === 0) {
    fs.chownSync(tmpPath, 0, gid);
  }
  fs.renameSync(tmpPath, filePath);
}

export function readJsonStrict(filePath, defaultValue = null) {
  let raw;
  try {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new StoreCorruptionError('Archivo inválido o enlace simbólico.', filePath);
    }
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') return defaultValue;
    if (err instanceof StoreCorruptionError) throw err;
    throw new StoreCorruptionError(`No se pudo leer ${path.basename(filePath)}.`, filePath);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new StoreCorruptionError(`JSON corrupto en ${path.basename(filePath)}.`, filePath);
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
    if (key === 'BACKEND_IMAGE' && !parsed.backendImage && IMAGE_DIGEST_RE.backend.test(val)) {
      parsed.backendImage = val;
    } else if (
      key === 'FRONTEND_IMAGE' &&
      !parsed.frontendImage &&
      IMAGE_DIGEST_RE.frontend.test(val)
    ) {
      parsed.frontendImage = val;
    } else {
      return { ok: false, error: `Referencia de imagen inválida o duplicada: ${key}` };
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
