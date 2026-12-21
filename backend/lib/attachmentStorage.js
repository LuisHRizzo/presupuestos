import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MIME_TO_EXT = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

export const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_ATTACHMENT_MIMES.has(file.mimetype)) {
      cb(new Error('Formato no permitido. Subí PDF, JPG, PNG o WEBP.'));
      return;
    }
    cb(null, true);
  },
});

export function sanitizeFilename(rawName, fallbackExt = '.pdf') {
  const base = path.basename(String(rawName || 'comprobante')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const trimmed = base.slice(0, 120) || 'comprobante';
  return path.extname(trimmed) ? trimmed : `${trimmed}${fallbackExt}`;
}

export function resolveSafeAttachmentPath(relativePath) {
  if (!relativePath) return null;
  const resolved = path.resolve(UPLOAD_ROOT, relativePath);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Ruta de archivo inválida.');
  }
  return resolved;
}

export async function saveAttachmentBuffer(subdir, entityId, file) {
  if (!file || !file.buffer) throw new Error('No se recibió ningún archivo.');
  if (!ALLOWED_ATTACHMENT_MIMES.has(file.mimetype)) {
    throw new Error('Formato no permitido. Subí PDF, JPG, PNG o WEBP.');
  }

  const ext = MIME_TO_EXT[file.mimetype] || '.bin';
  const safeOriginal = sanitizeFilename(file.originalname, ext);
  const uniqueName = `${entityId}-${crypto.randomUUID()}${ext}`;
  const relPath = path.join(subdir, uniqueName);
  const absPath = resolveSafeAttachmentPath(relPath);

  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, file.buffer);

  return {
    attachmentName: safeOriginal,
    attachmentMime: file.mimetype,
    attachmentPath: relPath,
    attachmentSize: file.size || file.buffer.length,
  };
}

export async function deleteAttachmentFile(relativePath) {
  if (!relativePath) return;
  try {
    const absPath = resolveSafeAttachmentPath(relativePath);
    if (absPath) await fs.unlink(absPath);
  } catch {
    // Ignorar si ya fue eliminado del disco
  }
}
