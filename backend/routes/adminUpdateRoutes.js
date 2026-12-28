import rateLimit from 'express-rate-limit';
import {
  getUpdateJob,
  getUpdateStatus,
  startUpdateApply,
  startUpdateCheck,
} from '../controllers/adminUpdatesController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { enforceSameOrigin, requireActiveAdmin } from '../middleware/requireActiveAdmin.js';

const readLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: (req) => `u:${req.user?.id || req.ip}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas consultas de estado. Esperá unos segundos.' },
});

const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  keyGenerator: (req) => `u:${req.user?.id || req.ip}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de actualización. Esperá un minuto.' },
});

export function registerAdminUpdateRoutes(app) {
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
