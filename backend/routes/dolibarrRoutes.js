import {
  testDolibarrHandler,
  pushClientHandler,
  syncPushClientsHandler,
  syncPullClientsHandler,
  pushQuoteHandler,
  pushProjectHandler,
  syncPushQuotesHandler,
  syncPullQuotesHandler,
  syncPushProjectsHandler,
  syncPullProjectsHandler,
  syncPushCatalogHandler,
  syncPullCatalogHandler,
  syncPullSuppliersHandler,
  syncPullTasksHandler,
  syncPushSuppliersHandler,
  syncPushTasksHandler,
  syncPullInvoicesHandler,
  syncPushInvoicesHandler,
  pushInvoiceHandler,
  syncPullUsersHandler,
  syncPushUsersHandler,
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
    '/api/dolibarr/quotes/sync-pull',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    syncPullQuotesHandler,
  );
  app.post(
    '/api/dolibarr/quotes/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushQuotesHandler,
    syncPullQuotesHandler,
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
    '/api/dolibarr/tasks/sync-pull',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    syncPullTasksHandler,
  );
  app.post(
    '/api/dolibarr/tasks/sync-push',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    syncPushTasksHandler,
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
    '/api/dolibarr/invoices/sync-pull',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    syncPullInvoicesHandler,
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
  app.post(
    '/api/dolibarr/users/sync-pull',
    requireAuth,
    requireRole('ADMIN'),
    syncPullUsersHandler,
  );
  app.post(
    '/api/dolibarr/users/sync-push',
    requireAuth,
    requireRole('ADMIN'),
    syncPushUsersHandler,
  );
}
