import express from 'express';
import cors from 'cors';
import multer from 'multer';
import 'dotenv/config';
import {
  processImport,
  previewImport,
  commitImport,
  listImportBatches,
} from './controllers/importController.js';
import {
  listProducts,
  searchProductsHandler,
  lookupProductsByCodes,
  createProduct,
  updateProduct,
  deleteProduct,
} from './controllers/productController.js';
import {
  listServices, createService, updateService, deleteService, seedServices,
  listKits, createKit, updateKit, deleteKit,
} from './controllers/serviceController.js';
import { login, me, changePassword } from './controllers/authController.js';
import { listUsers, createUser, updateUser } from './controllers/userController.js';
import { getConfig, updateConfig } from './controllers/configController.js';
import {
  listSuppliers, createSupplier, updateSupplier, deleteSupplier,
} from './controllers/supplierController.js';
import {
  listClients, getClient, createClient, updateClient, deleteClient,
  createContact, updateContact, deleteContact,
} from './controllers/clientController.js';
import {
  listPipelineUsers,
  listOpportunities,
  getOpportunity,
  createOpportunity,
  updateOpportunity,
  updateOpportunityStage,
  deleteOpportunity,
  createOpportunityActivity,
  updateActivity,
  deleteActivity,
  upsertPreventa,
} from './controllers/opportunityController.js';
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
} from './controllers/projectController.js';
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
} from './controllers/financeController.js';
import {
  listAuditLogs,
  exportAuditCsv,
  listTrash,
  restoreProject,
  restoreInvoice,
} from './controllers/auditController.js';
import {
  listQuotes, getQuote, createQuote, updateQuote, updateQuoteStatus,
  cloneQuote, deleteQuote, generateQuoteProposalTemplate, generateOfferLetterHandler, getPublicQuote,
  toggleManagerApproval,
} from './controllers/quoteController.js';
import { getJwtSecret, requireAuth, requireRole } from './middleware/auth.js';

// Validar secreto JWT al arrancar (en producción exige valor seguro)
getJwtSecret();

const app = express();
const port = 3001;

app.use(cors());
app.use(express.json());

const storage = multer.memoryStorage();
const upload = multer({ storage });

// ─── Health check (sin auth — para Docker/Coolify) ─────
app.get('/health', (req, res) => res.json({ status: 'ok', ts: Date.now() }));

// ─── AUTENTICACIÓN ─────────────────────────────────────
app.post('/api/auth/login',           login);
app.get('/api/auth/me',               requireAuth, me);
app.post('/api/auth/change-password', requireAuth, changePassword);

// ─── USUARIOS (solo ADMIN) ─────────────────────────────
app.get('/api/users',       requireAuth, requireRole('ADMIN'), listUsers);
app.post('/api/users',      requireAuth, requireRole('ADMIN'), createUser);
app.patch('/api/users/:id', requireAuth, requireRole('ADMIN'), updateUser);

// ─── CONFIGURACIÓN GLOBAL ──────────────────────────────
app.get('/api/config', requireAuth, getConfig);
app.put('/api/config', requireAuth, requireRole('ADMIN', 'PM'), updateConfig);

// ─── PROVEEDORES ───────────────────────────────────────
app.get('/api/suppliers',        requireAuth, listSuppliers);
app.post('/api/suppliers',       requireAuth, requireRole('ADMIN', 'PM'), createSupplier);
app.patch('/api/suppliers/:id',  requireAuth, requireRole('ADMIN', 'PM'), updateSupplier);
app.delete('/api/suppliers/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteSupplier);

// ─── IMPORTACIÓN DE LISTAS EXCEL ───────────────────────
app.post('/api/import/preview', requireAuth, requireRole('ADMIN', 'PM'), upload.single('file'), previewImport);
app.post('/api/import/commit',  requireAuth, requireRole('ADMIN', 'PM'), upload.single('file'), commitImport);
app.get('/api/import/batches',  requireAuth, requireRole('ADMIN', 'PM'), listImportBatches);

app.post('/api/upload', requireAuth, requireRole('ADMIN', 'PM'), upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });
  try {
    const result = await processImport(req.file, req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Error procesando archivo:', error);
    res.status(500).json({ error: 'Error procesando archivo: ' + error.message });
  }
});

// ─── PRODUCTOS / CATÁLOGO ──────────────────────────────
app.get('/api/products',              requireAuth, listProducts);
app.get('/api/products/search',       requireAuth, searchProductsHandler);
app.post('/api/products/lookup-codes', requireAuth, lookupProductsByCodes);
app.post('/api/products',             requireAuth, requireRole('ADMIN', 'PM'), createProduct);
app.patch('/api/products/:id',  requireAuth, requireRole('ADMIN', 'PM'), updateProduct);
app.delete('/api/products/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteProduct);

// ─── SERVICIOS TABULADOS ───────────────────────────────
app.get('/api/services',        requireAuth, listServices);
app.post('/api/services',       requireAuth, requireRole('ADMIN', 'PM'), createService);
app.put('/api/services/:id',    requireAuth, requireRole('ADMIN', 'PM'), updateService);
app.patch('/api/services/:id',  requireAuth, requireRole('ADMIN', 'PM'), updateService);
app.delete('/api/services/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteService);
app.post('/api/services/seed',  requireAuth, requireRole('ADMIN', 'PM'), seedServices);

// ─── KITS ──────────────────────────────────────────────
app.get('/api/kits',        requireAuth, listKits);
app.post('/api/kits',       requireAuth, requireRole('ADMIN', 'PM'), createKit);
app.put('/api/kits/:id',    requireAuth, requireRole('ADMIN', 'PM'), updateKit);
app.delete('/api/kits/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteKit);

// ─── CLIENTES Y CONTACTOS (CRM) ────────────────────────
app.get('/api/clients',        requireAuth, listClients);
app.get('/api/clients/:id',    requireAuth, getClient);
app.post('/api/clients',       requireAuth, createClient);
app.patch('/api/clients/:id',  requireAuth, updateClient);
app.delete('/api/clients/:id', requireAuth, deleteClient);
app.post('/api/clients/:id/contacts',              requireAuth, createContact);
app.patch('/api/clients/:id/contacts/:contactId',  requireAuth, updateContact);
app.delete('/api/clients/:id/contacts/:contactId', requireAuth, deleteContact);

// ─── EMBUDO DE VENTAS (OPORTUNIDADES & ACTIVIDADES) ────
app.get('/api/opportunities/owners',          requireAuth, requireRole('ADMIN', 'PM'), listPipelineUsers);
app.get('/api/opportunities',                 requireAuth, listOpportunities);
app.get('/api/opportunities/:id',             requireAuth, getOpportunity);
app.post('/api/opportunities',                requireAuth, createOpportunity);
app.patch('/api/opportunities/:id',           requireAuth, updateOpportunity);
app.patch('/api/opportunities/:id/stage',     requireAuth, updateOpportunityStage);
app.put('/api/opportunities/:id/preventa',    requireAuth, upsertPreventa);
app.delete('/api/opportunities/:id',          requireAuth, deleteOpportunity);
app.post('/api/opportunities/:id/activities', requireAuth, createOpportunityActivity);
app.patch('/api/activities/:id',              requireAuth, updateActivity);
app.delete('/api/activities/:id',             requireAuth, deleteActivity);

// ─── PROYECTOS, TAREAS, HORAS Y MATERIALES (FASE 2) ────
app.get('/api/projects/my-tasks',            requireAuth, listMyTasks);
app.get('/api/projects/resource-load',       requireAuth, requireRole('ADMIN', 'PM'), getResourceLoad);
app.get('/api/projects',                     requireAuth, listProjects);
app.get('/api/projects/:id',                 requireAuth, getProject);
app.post('/api/projects',                    requireAuth, requireRole('ADMIN', 'PM'), createProject);
app.patch('/api/projects/:id',               requireAuth, requireRole('ADMIN', 'PM'), updateProject);
app.delete('/api/projects/:id',              requireAuth, requireRole('ADMIN', 'PM'), deleteProject);
app.post('/api/projects/:id/apply-template', requireAuth, requireRole('ADMIN', 'PM'), applyProjectTemplate);
app.put('/api/projects/:id/activation',      requireAuth, requireRole('ADMIN', 'PM'), updateProjectActivation);
app.put('/api/projects/:id/lock',            requireAuth, requireRole('ADMIN'), toggleProjectLock);

app.post('/api/projects/:id/phases',         requireAuth, requireRole('ADMIN', 'PM'), createPhase);
app.patch('/api/phases/:phaseId',            requireAuth, requireRole('ADMIN', 'PM'), updatePhase);
app.delete('/api/phases/:phaseId',           requireAuth, requireRole('ADMIN', 'PM'), deletePhase);

app.post('/api/projects/:id/tasks',          requireAuth, requireRole('ADMIN', 'PM'), createTask);
app.patch('/api/tasks/:taskId',              requireAuth, updateTask);
app.delete('/api/tasks/:taskId',             requireAuth, requireRole('ADMIN', 'PM'), deleteTask);
app.post('/api/tasks/:taskId/time-logs',     requireAuth, logTaskTime);
app.delete('/api/time-logs/:logId',          requireAuth, deleteTaskTimeLog);

app.post('/api/projects/:id/materials',      requireAuth, requireRole('ADMIN', 'PM'), createMaterial);
app.patch('/api/materials/:materialId',      requireAuth, updateMaterial);
app.delete('/api/materials/:materialId',     requireAuth, requireRole('ADMIN', 'PM'), deleteMaterial);

// ─── CONTABILIDAD, IMPUESTOS Y ABONOS (FASE 3 - ADMIN/PM) ──
app.get('/api/finance/overview',                   requireAuth, requireRole('ADMIN', 'PM'), getFinanceOverview);
app.get('/api/projects/:id/finance',               requireAuth, requireRole('ADMIN', 'PM'), getProjectFinance);
app.post('/api/projects/:id/invoices',             requireAuth, requireRole('ADMIN', 'PM'), createInvoice);
app.patch('/api/invoices/:invoiceId',              requireAuth, requireRole('ADMIN', 'PM'), updateInvoice);
app.delete('/api/invoices/:invoiceId',             requireAuth, requireRole('ADMIN', 'PM'), deleteInvoice);
app.post('/api/projects/:id/expenses',             requireAuth, requireRole('ADMIN', 'PM'), createExpense);
app.patch('/api/expenses/:expenseId',              requireAuth, requireRole('ADMIN', 'PM'), updateExpense);
app.delete('/api/expenses/:expenseId',             requireAuth, requireRole('ADMIN', 'PM'), deleteExpense);
app.post('/api/projects/:id/subscriptions',        requireAuth, requireRole('ADMIN', 'PM'), createSubscription);
app.delete('/api/subscriptions/:subscriptionId',   requireAuth, requireRole('ADMIN', 'PM'), deleteSubscription);
app.post('/api/subscription-periods/:periodId/invoice', requireAuth, requireRole('ADMIN', 'PM'), invoiceSubscriptionPeriod);

// ─── AUDITORÍA INMUTABLE Y GOBIERNO ────────────────────
app.get('/api/audit/export', requireAuth, requireRole('ADMIN', 'PM'), exportAuditCsv);
app.get('/api/audit',        requireAuth, requireRole('ADMIN', 'PM'), listAuditLogs);
app.get('/api/governance/trash',                 requireAuth, requireRole('ADMIN'), listTrash);
app.post('/api/governance/projects/:id/restore', requireAuth, requireRole('ADMIN'), restoreProject);
app.post('/api/governance/invoices/:id/restore', requireAuth, requireRole('ADMIN'), restoreInvoice);

// ─── PRESUPUESTOS ──────────────────────────────────────
app.get('/api/quotes',                         requireAuth, listQuotes);
app.get('/api/quotes/:id',                     requireAuth, getQuote);
app.post('/api/quotes',                        requireAuth, createQuote);
app.put('/api/quotes/:id',                     requireAuth, updateQuote);
app.patch('/api/quotes/:id/status',            requireAuth, updateQuoteStatus);
app.post('/api/quotes/:id/manager-approve',    requireAuth, requireRole('ADMIN', 'PM'), toggleManagerApproval);
app.post('/api/quotes/:id/clone',              requireAuth, cloneQuote);
app.post('/api/quotes/generate-offer-letter',  requireAuth, generateOfferLetterHandler);
app.post('/api/quotes/:id/proposal-template',    requireAuth, generateQuoteProposalTemplate);
app.delete('/api/quotes/:id',                  requireAuth, deleteQuote);

// ─── VISTA PÚBLICA COMPARTIBLE (sin auth) ──────────────
app.get('/api/public/quotes/:shareToken', getPublicQuote);

app.listen(port, () => {
  console.log(`✅ Backend IOTEK corriendo en http://localhost:${port}`);
});
