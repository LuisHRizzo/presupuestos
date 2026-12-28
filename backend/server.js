import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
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
  listServices,
  createService,
  updateService,
  deleteService,
  seedServices,
  listKits,
  createKit,
  updateKit,
  deleteKit,
} from './controllers/serviceController.js';
import { login, me, changePassword } from './controllers/authController.js';
import { listUsers, createUser, updateUser } from './controllers/userController.js';
import { getConfig, updateConfig } from './controllers/configController.js';
import {
  listSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} from './controllers/supplierController.js';
import {
  listClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
  createContact,
  updateContact,
  deleteContact,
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
  listAuditLogs,
  exportAuditCsv,
  listTrash,
  restoreProject,
  restoreInvoice,
} from './controllers/auditController.js';
import {
  listQuotes,
  getQuote,
  createQuote,
  updateQuote,
  updateQuoteStatus,
  cloneQuote,
  deleteQuote,
  generateQuoteProposalTemplate,
  generateBudgetContentHandler,
  generateOfferLetterHandler,
  getPublicQuote,
  toggleManagerApproval,
} from './controllers/quoteController.js';
import { registerProjectFinanceRoutes } from './routes/projectFinanceRoutes.js';
import { registerDolibarrRoutes } from './routes/dolibarrRoutes.js';
import { registerAdminUpdateRoutes } from './routes/adminUpdateRoutes.js';
import { getJwtSecret, requireAuth, requireRole } from './middleware/auth.js';

getJwtSecret();

const app = express();
const port = 3001;

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors());
app.use(express.json());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Intentá nuevamente en 15 minutos.' },
});

const storage = multer.memoryStorage();
const upload = multer({ storage });

// Health check (sin auth — para Docker/Coolify)
app.get('/health', (req, res) => res.json({ status: 'ok', ts: Date.now() }));

// Autenticación y usuarios
app.post('/api/auth/login', authLimiter, login);
app.get('/api/auth/me', requireAuth, me);
app.post('/api/auth/change-password', authLimiter, requireAuth, changePassword);

app.get('/api/users', requireAuth, requireRole('ADMIN'), listUsers);
app.post('/api/users', requireAuth, requireRole('ADMIN'), createUser);
app.patch('/api/users/:id', requireAuth, requireRole('ADMIN'), updateUser);

app.get('/api/config', requireAuth, getConfig);
app.put('/api/config', requireAuth, requireRole('ADMIN', 'PM'), updateConfig);

// Proveedores
app.get('/api/suppliers', requireAuth, listSuppliers);
app.post('/api/suppliers', requireAuth, requireRole('ADMIN', 'PM'), createSupplier);
app.patch('/api/suppliers/:id', requireAuth, requireRole('ADMIN', 'PM'), updateSupplier);
app.delete('/api/suppliers/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteSupplier);

// Importación de listas Excel
app.post(
  '/api/import/preview',
  requireAuth,
  requireRole('ADMIN', 'PM'),
  upload.single('file'),
  previewImport,
);
app.post(
  '/api/import/commit',
  requireAuth,
  requireRole('ADMIN', 'PM'),
  upload.single('file'),
  commitImport,
);
app.get('/api/import/batches', requireAuth, requireRole('ADMIN', 'PM'), listImportBatches);

app.post(
  '/api/upload',
  requireAuth,
  requireRole('ADMIN', 'PM'),
  upload.single('file'),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });
    try {
      const result = await processImport(req.file, req.user.id);
      res.json(result);
    } catch (error) {
      console.error('Error procesando archivo:', error);
      res.status(500).json({ error: 'Error procesando archivo: ' + error.message });
    }
  },
);

// Productos, servicios y kits
app.get('/api/products', requireAuth, listProducts);
app.get('/api/products/search', requireAuth, searchProductsHandler);
app.post('/api/products/lookup-codes', requireAuth, lookupProductsByCodes);
app.post('/api/products', requireAuth, requireRole('ADMIN', 'PM'), createProduct);
app.patch('/api/products/:id', requireAuth, requireRole('ADMIN', 'PM'), updateProduct);
app.delete('/api/products/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteProduct);

app.get('/api/services', requireAuth, listServices);
app.post('/api/services', requireAuth, requireRole('ADMIN', 'PM'), createService);
app.put('/api/services/:id', requireAuth, requireRole('ADMIN', 'PM'), updateService);
app.patch('/api/services/:id', requireAuth, requireRole('ADMIN', 'PM'), updateService);
app.delete('/api/services/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteService);
app.post('/api/services/seed', requireAuth, requireRole('ADMIN', 'PM'), seedServices);

app.get('/api/kits', requireAuth, listKits);
app.post('/api/kits', requireAuth, requireRole('ADMIN', 'PM'), createKit);
app.put('/api/kits/:id', requireAuth, requireRole('ADMIN', 'PM'), updateKit);
app.delete('/api/kits/:id', requireAuth, requireRole('ADMIN', 'PM'), deleteKit);

// Clientes y contactos (CRM)
app.get('/api/clients', requireAuth, listClients);
app.get('/api/clients/:id', requireAuth, getClient);
app.post('/api/clients', requireAuth, createClient);
app.patch('/api/clients/:id', requireAuth, updateClient);
app.delete('/api/clients/:id', requireAuth, deleteClient);
app.post('/api/clients/:id/contacts', requireAuth, createContact);
app.patch('/api/clients/:id/contacts/:contactId', requireAuth, updateContact);
app.delete('/api/clients/:id/contacts/:contactId', requireAuth, deleteContact);

// Embudo de ventas
app.get('/api/opportunities/owners', requireAuth, requireRole('ADMIN', 'PM'), listPipelineUsers);
app.get('/api/opportunities', requireAuth, listOpportunities);
app.get('/api/opportunities/:id', requireAuth, getOpportunity);
app.post('/api/opportunities', requireAuth, createOpportunity);
app.patch('/api/opportunities/:id', requireAuth, updateOpportunity);
app.patch('/api/opportunities/:id/stage', requireAuth, updateOpportunityStage);
app.put('/api/opportunities/:id/preventa', requireAuth, upsertPreventa);
app.delete('/api/opportunities/:id', requireAuth, deleteOpportunity);
app.post('/api/opportunities/:id/activities', requireAuth, createOpportunityActivity);
app.patch('/api/activities/:id', requireAuth, updateActivity);
app.delete('/api/activities/:id', requireAuth, deleteActivity);

// Proyectos, finanzas y comisiones + Dolibarr
registerProjectFinanceRoutes(app);
registerDolibarrRoutes(app);
registerAdminUpdateRoutes(app);

// Auditoría y gobierno
app.get('/api/audit/export', requireAuth, requireRole('ADMIN', 'PM'), exportAuditCsv);
app.get('/api/audit', requireAuth, requireRole('ADMIN', 'PM'), listAuditLogs);
app.get('/api/governance/trash', requireAuth, requireRole('ADMIN'), listTrash);
app.post('/api/governance/projects/:id/restore', requireAuth, requireRole('ADMIN'), restoreProject);
app.post('/api/governance/invoices/:id/restore', requireAuth, requireRole('ADMIN'), restoreInvoice);

// Presupuestos y vista pública
app.get('/api/quotes', requireAuth, listQuotes);
app.get('/api/quotes/:id', requireAuth, getQuote);
app.post('/api/quotes', requireAuth, createQuote);
app.put('/api/quotes/:id', requireAuth, updateQuote);
app.patch('/api/quotes/:id/status', requireAuth, updateQuoteStatus);
app.post(
  '/api/quotes/:id/manager-approve',
  requireAuth,
  requireRole('ADMIN', 'PM'),
  toggleManagerApproval,
);
app.post('/api/quotes/:id/clone', requireAuth, cloneQuote);
app.post('/api/quotes/generate-budget-content', requireAuth, generateBudgetContentHandler);
app.post('/api/quotes/generate-offer-letter', requireAuth, generateOfferLetterHandler);
app.post('/api/quotes/:id/proposal-template', requireAuth, generateQuoteProposalTemplate);
app.delete('/api/quotes/:id', requireAuth, deleteQuote);

app.get('/api/public/quotes/:shareToken', getPublicQuote);

app.listen(port, () => {
  console.log(`✅ Backend IOTEK corriendo en http://localhost:${port}`);
});
