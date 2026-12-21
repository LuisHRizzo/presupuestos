import jwt from 'jsonwebtoken';

const DEV_FALLBACK_SECRET = 'iotec-secret-dev-only';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production' && (!secret || secret === DEV_FALLBACK_SECRET)) {
    throw new Error('JWT_SECRET debe estar configurado en producción con un valor seguro.');
  }
  return secret || DEV_FALLBACK_SECRET;
}

/**
 * Middleware que verifica el JWT en Authorization: Bearer <token>.
 * Adjunta req.user = { id, nombre, email, role }.
 */
export function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Autenticación requerida.' });
  }

  try {
    const payload = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    req.user = {
      id: payload.id,
      nombre: payload.nombre,
      email: payload.email,
      role: payload.role,
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Sesión expirada. Ingresá de nuevo.', expired: true });
    }
    return res.status(401).json({ error: 'Token inválido.' });
  }
}

/**
 * Middleware de autorización por rol.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'No tenés permisos para realizar esta acción.' });
    }
    next();
  };
}
