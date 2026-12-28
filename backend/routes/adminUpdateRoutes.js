import { rateLimit } from 'express-rate-limit';
import {
  getUpdateJob,
  getUpdateStatus,
  startUpdateApply,
  startUpdateCheck,
} from '../controllers/adminUpdatesController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { enforceSameOrigin, requireActiveAdmin } from '../middleware/requireActiveAdmin.js';

const adminRateKey = (req) => `admin:${req.adminUser.id}`;

export function createUpdateRateLimiters({ readMax = 60, writeMax = 12 } = {}) {
  const readLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: readMax,
    keyGenerator: adminRateKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas consultas de estado. Esperá unos segundos.' },
  });

  const writeLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: writeMax,
    keyGenerator: adminRateKey,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos de actualización. Esperá un minuto.' },
  });

  return { readLimiter, writeLimiter };
}

export function registerAdminUpdateRoutes(app) {
  const { readLimiter, writeLimiter } = createUpdateRateLimiters();
  const adminChain = [requireAuth, requireRole('ADMIN'), requireActiveAdmin];

  app.get('/api/admin/updates/status', ...adminChain, readLimiter, getUpdateStatus);
  app.get('/api/admin/updates/jobs/:jobId', ...adminChain, readLimiter, getUpdateJob);
  app.post(
    '/api/admin/updates/check',
    ...adminChain,
    enforceSameOrigin,
    writeLimiter,
    startUpdateCheck,
  );
  app.post(
    '/api/admin/updates/apply',
    ...adminChain,
    enforceSameOrigin,
    writeLimiter,
    startUpdateApply,
  );
}
