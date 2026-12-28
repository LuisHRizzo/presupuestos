import prisma from '../lib/prisma.js';

const DEFAULT_ALLOWED_ORIGINS = ['https://presupuestos.iotek.dydns.io'];

export function createRequireActiveAdmin(prismaClient = prisma) {
  return async function requireActiveAdmin(req, res, next) {
    try {
      if (!req.user?.id) {
        return res.status(401).json({ error: 'Autenticación requerida.' });
      }
      const user = await prismaClient.user.findUnique({
        where: { id: req.user.id },
        select: {
          id: true,
          nombre: true,
          email: true,
          role: true,
          activo: true,
        },
      });
      if (!user || !user.activo) {
        return res.status(401).json({ error: 'Usuario inactivo o inexistente.' });
      }
      if (user.role !== 'ADMIN') {
        return res
          .status(403)
          .json({ error: 'Solo un administrador activo puede operar actualizaciones.' });
      }
      req.adminUser = user;
      next();
    } catch {
      return res.status(500).json({ error: 'Error interno validando permisos.' });
    }
  };
}

export const requireActiveAdmin = createRequireActiveAdmin();

function normalizeOrigin(urlValue) {
  if (!urlValue || typeof urlValue !== 'string') return null;
  try {
    const parsed = new URL(urlValue.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function getAllowedUpdaterOrigins() {
  const raw = String(process.env.UPDATER_ALLOWED_ORIGINS || '').trim();
  const list = raw ? raw.split(',') : DEFAULT_ALLOWED_ORIGINS;
  return new Set(list.map(normalizeOrigin).filter(Boolean));
}

export function enforceSameOrigin(req, res, next) {
  const allowedOrigins = getAllowedUpdaterOrigins();
  const originHeader = req.headers?.['origin'];
  const refererHeader = req.headers?.['referer'];

  if (originHeader !== undefined) {
    const origin = normalizeOrigin(String(originHeader));
    if (!origin || !allowedOrigins.has(origin)) {
      return res.status(403).json({ error: 'Origen no autorizado para esta operación.' });
    }
    return next();
  }

  if (refererHeader !== undefined) {
    const refererOrigin = normalizeOrigin(String(refererHeader));
    if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
      return res.status(403).json({ error: 'Referer no autorizado para esta operación.' });
    }
    return next();
  }

  return res.status(403).json({ error: 'Se requiere cabecera Origin autorizada.' });
}
