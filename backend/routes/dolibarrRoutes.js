import {
  testDolibarrHandler,
  pushClientHandler,
  syncPushClientsHandler,
  syncPullClientsHandler,
  pushQuoteHandler,
  pushProjectHandler,
  syncPushQuotesHandler,
  syncPushProjectsHandler,
  syncPullProjectsHandler,
  syncPushCatalogHandler,
  syncPullCatalogHandler,
  syncPullSuppliersHandler,
  syncPushSuppliersHandler,
  syncPushInvoicesHandler,
  pushInvoiceHandler,
} from '../controllers/dolibarrController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export function registerDolibarrRoutes(app) {
  app.post('/api/dolibarr/test', requireAuth, requireRole('ADMIN'), testDolibarrHandler);
  app.post(
    '/api/dolibarr/clients/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushClientsHandler,
  );
  app.post(
    '/api/dolibarr/clients/sync-pull',
    requireAuth,
    requireRole('ADMIN'),
    syncPullClientsHandler,
  );
  app.post('/api/dolibarr/clients/:id/push', requireAuth, requireRole('ADMIN'), pushClientHandler);
  app.post(
    '/api/dolibarr/quotes/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushQuotesHandler,
  );
  app.post(
    '/api/dolibarr/projects/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushProjectsHandler,
  );
  app.post(
    '/api/dolibarr/projects/sync-pull',
    requireAuth,
    requireRole('ADMIN'),
    syncPullProjectsHandler,
  );
  app.post(
    '/api/dolibarr/quotes/:id/push',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    pushQuoteHandler,
  );
  app.post(
    '/api/dolibarr/projects/:id/push',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    pushProjectHandler,
  );
  app.post(
    '/api/dolibarr/catalog/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushCatalogHandler,
  );
  app.post(
    '/api/dolibarr/catalog/sync-pull',
    requireAuth,
    requireRole('ADMIN'),
    syncPullCatalogHandler,
  );
  app.post(
    '/api/dolibarr/suppliers/sync-pull',
    requireAuth,
    requireRole('ADMIN'),
    syncPullSuppliersHandler,
  );
  app.post(
    '/api/dolibarr/suppliers/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushSuppliersHandler,
  );
  app.post(
    '/api/dolibarr/invoices/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushInvoicesHandler,
  );
  app.post(
    '/api/dolibarr/invoices/:id/push',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    pushInvoiceHandler,
  );
}
