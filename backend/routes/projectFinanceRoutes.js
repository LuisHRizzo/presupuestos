import {
  listMyTasks,
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
  createPhase,
  updatePhase,
  deletePhase,
  createTask,
  updateTask,
  deleteTask,
  logTaskTime,
  deleteTaskTimeLog,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  applyProjectTemplate,
  getResourceLoad,
  updateProjectActivation,
  toggleProjectLock,
} from '../controllers/projectController.js';
import {
  createDefaultProjectPhases,
  linkQuoteToProject,
} from '../controllers/projectQuoteLinkController.js';
import {
  getProjectFinance,
  getFinanceOverview,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  createExpense,
  updateExpense,
  deleteExpense,
  createSubscription,
  deleteSubscription,
  invoiceSubscriptionPeriod,
} from '../controllers/financeController.js';
import {
  listCommissions,
  upsertProjectCommission,
  updateCommission,
  deleteCommission,
  syncAllCommissions,
  updateProjectCommissionOption,
} from '../controllers/commissionController.js';
import {
  createGeneralExpense,
  createGeneralInvoice,
} from '../controllers/generalFinanceController.js';
import {
  uploadInvoiceAttachment,
  downloadInvoiceAttachment,
  deleteInvoiceAttachment,
  uploadExpenseAttachment,
  downloadExpenseAttachment,
  deleteExpenseAttachment,
} from '../controllers/financeAttachmentController.js';
import {
  listProjectDeliveryNotes,
  getDeliveryNote,
  createDeliveryNote,
  cancelDeliveryNote,
  uploadDeliveryNoteAttachment,
  getDeliveryNoteAttachment,
  syncDeliveryNoteToDolibarr,
} from '../controllers/deliveryNoteController.js';
import { attachmentUpload } from '../lib/attachmentStorage.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export function registerProjectFinanceRoutes(app) {
  // Proyectos, tareas, horas y materiales
  app.get('/api/projects/my-tasks', requireAuth, listMyTasks);
  app.get('/api/projects/resource-load', requireAuth, requireRole('ADMIN', 'PM'), getResourceLoad);
  app.get('/api/projects', requireAuth, listProjects);
  app.get('/api/projects/:id', requireAuth, getProject);
  app.post('/api/projects', requireAuth, requireRole('ADMIN', 'PM'), createProject);
  app.patch('/api/projects/:id', requireAuth, requireRole('ADMIN', 'PM'), updateProject);
  app.delete('/api/projects/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteProject);
  app.post(
    '/api/projects/:id/apply-template',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    applyProjectTemplate,
  );
  app.post(
    '/api/projects/:id/link-quote',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    linkQuoteToProject,
  );
  app.post(
    '/api/projects/:id/default-phases',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    createDefaultProjectPhases,
  );
  app.put(
    '/api/projects/:id/activation',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    updateProjectActivation,
  );
  app.put('/api/projects/:id/lock', requireAuth, requireRole('ADMIN'), toggleProjectLock);

  app.post('/api/projects/:id/phases', requireAuth, requireRole('ADMIN', 'PM'), createPhase);
  app.patch('/api/phases/:phaseId', requireAuth, requireRole('ADMIN', 'PM'), updatePhase);
  app.delete('/api/phases/:phaseId', requireAuth, requireRole('ADMIN', 'PM'), deletePhase);

  app.post('/api/projects/:id/tasks', requireAuth, requireRole('ADMIN', 'PM'), createTask);
  app.patch('/api/tasks/:taskId', requireAuth, updateTask);
  app.delete('/api/tasks/:taskId', requireAuth, requireRole('ADMIN', 'PM'), deleteTask);
  app.post('/api/tasks/:taskId/time-logs', requireAuth, logTaskTime);
  app.delete('/api/time-logs/:logId', requireAuth, deleteTaskTimeLog);

  app.post('/api/projects/:id/materials', requireAuth, requireRole('ADMIN', 'PM'), createMaterial);
  app.patch('/api/materials/:materialId', requireAuth, updateMaterial);
  app.delete('/api/materials/:materialId', requireAuth, requireRole('ADMIN', 'PM'), deleteMaterial);

  // Remitos de entrega de materiales
  app.get('/api/projects/:id/delivery-notes', requireAuth, listProjectDeliveryNotes);
  app.post('/api/projects/:id/delivery-notes', requireAuth, createDeliveryNote);
  app.get('/api/delivery-notes/:noteId', requireAuth, getDeliveryNote);
  app.patch(
    '/api/delivery-notes/:noteId/cancel',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    cancelDeliveryNote,
  );
  app.post(
    '/api/delivery-notes/:noteId/attachment',
    requireAuth,
    attachmentUpload.single('file'),
    uploadDeliveryNoteAttachment,
  );
  app.get('/api/delivery-notes/:noteId/attachment', requireAuth, getDeliveryNoteAttachment);
  app.post('/api/delivery-notes/:noteId/sync-dolibarr', requireAuth, syncDeliveryNoteToDolibarr);

  // Contabilidad, impuestos y abonos
  app.get('/api/finance/overview', requireAuth, requireRole('ADMIN', 'PM'), getFinanceOverview);
  app.post(
    '/api/finance/general-invoices',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    createGeneralInvoice,
  );
  app.post(
    '/api/finance/general-expenses',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    createGeneralExpense,
  );
  app.get('/api/projects/:id/finance', requireAuth, requireRole('ADMIN', 'PM'), getProjectFinance);
  app.post('/api/projects/:id/invoices', requireAuth, requireRole('ADMIN', 'PM'), createInvoice);
  app.patch('/api/invoices/:invoiceId', requireAuth, requireRole('ADMIN', 'PM'), updateInvoice);
  app.delete('/api/invoices/:invoiceId', requireAuth, requireRole('ADMIN', 'PM'), deleteInvoice);
  app.post('/api/projects/:id/expenses', requireAuth, requireRole('ADMIN', 'PM'), createExpense);
  app.patch('/api/expenses/:expenseId', requireAuth, requireRole('ADMIN', 'PM'), updateExpense);
  app.delete('/api/expenses/:expenseId', requireAuth, requireRole('ADMIN', 'PM'), deleteExpense);
  app.post(
    '/api/invoices/:invoiceId/attachment',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    attachmentUpload.single('file'),
    uploadInvoiceAttachment,
  );
  app.get('/api/invoices/:invoiceId/attachment', requireAuth, downloadInvoiceAttachment);
  app.delete(
    '/api/invoices/:invoiceId/attachment',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    deleteInvoiceAttachment,
  );
  app.post(
    '/api/expenses/:expenseId/attachment',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    attachmentUpload.single('file'),
    uploadExpenseAttachment,
  );
  app.get('/api/expenses/:expenseId/attachment', requireAuth, downloadExpenseAttachment);
  app.delete(
    '/api/expenses/:expenseId/attachment',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    deleteExpenseAttachment,
  );
  app.post(
    '/api/projects/:id/subscriptions',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    createSubscription,
  );
  app.delete(
    '/api/subscriptions/:subscriptionId',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    deleteSubscription,
  );
  app.post(
    '/api/subscription-periods/:periodId/invoice',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    invoiceSubscriptionPeriod,
  );

  // Comisiones por proyecto
  app.get('/api/commissions', requireAuth, listCommissions);
  app.post('/api/commissions/sync', requireAuth, requireRole('ADMIN'), syncAllCommissions);
  app.post(
    '/api/projects/:id/commissions',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    upsertProjectCommission,
  );
  app.patch(
    '/api/projects/:id/commissions/option',
    requireAuth,
    requireRole('ADMIN', 'PM'),
    updateProjectCommissionOption,
  );
  app.patch('/api/commissions/:id', requireAuth, requireRole('ADMIN'), updateCommission);
  app.delete('/api/commissions/:id', requireAuth, requireRole('ADMIN'), deleteCommission);
}
