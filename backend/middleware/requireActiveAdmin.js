import prisma from '../lib/prisma.js';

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
          password: true,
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
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Error validando administrador.' });
    }
  };
}

export const requireActiveAdmin = createRequireActiveAdmin();

function extractHost(urlValue) {
  if (!urlValue) return null;
  try {
    return new URL(urlValue).host.toLowerCase();
  } catch {
    return null;
  }
}

export function enforceSameOrigin(req, res, next) {
  const allowedHosts = new Set();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers['host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (hostHeader) allowedHosts.add(hostHeader);

  const extraOrigins = String(process.env.UPDATER_ALLOWED_ORIGINS || '')
    .split(',')
    .map((v) => extractHost(v.trim()))
    .filter(Boolean);
  for (const h of extraOrigins) allowedHosts.add(h);

  const origin = req.headers['origin'];
  if (origin) {
    const originHost = extractHost(origin);
    if (!originHost || (allowedHosts.size > 0 && !allowedHosts.has(originHost))) {
      return res.status(403).json({ error: 'Origen no autorizado para esta operación.' });
    }
    return next();
  }

  const referer = req.headers['referer'];
  if (referer) {
    const refererHost = extractHost(referer);
    if (!refererHost || (allowedHosts.size > 0 && !allowedHosts.has(refererHost))) {
      return res.status(403).json({ error: 'Referer no autorizado para esta operación.' });
    }
  }

  return next();
}
