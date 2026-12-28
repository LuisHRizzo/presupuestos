import { z } from 'zod';
import { logAudit } from '../lib/audit.js';
import {
  pullCatalogFromDolibarr,
  pullClientsFromDolibarr,
  pullInvoicesFromDolibarr,
  pullProjectsFromDolibarr,
  pullQuotesFromDolibarr,
  pullSuppliersFromDolibarr,
  pullTasksFromDolibarr,
  pullUsersFromDolibarr,
  pushAllCatalogToDolibarr,
  pushAllClientsToDolibarr,
  pushAllInvoicesToDolibarr,
  pushAllProjectsToDolibarr,
  pushAllQuotesToDolibarr,
  pushAllSuppliersToDolibarr,
  pushAllTasksToDolibarr,
  pushAllUsersToDolibarr,
  pushClientToDolibarr,
  pushInvoiceToDolibarr,
  pushProjectToDolibarr,
  pushQuoteToDolibarr,
  testDolibarrConnection,
} from '../services/dolibarrService.js';

const testSchema = z.object({
  dolibarrUrl: z.string().trim().url().optional(),
  dolibarrApiKey: z.string().trim().optional(),
});

// ── POST /api/dolibarr/test ────────────────────────────
export async function testDolibarrHandler(req, res) {
  try {
    const parsed = testSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }
    const result = await testDolibarrConnection(parsed.data);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/clients/:id/push ────────────────
export async function pushClientHandler(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const result = await pushClientToDolibarr(id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'CLIENT',
      entityId: id,
      summary: `${req.user.nombre} sincronizó cliente #${id} hacia Dolibarr (#${result.dolibarrId}, ${result.contactsSynced} contactos)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/clients/sync-push ───────────────
export async function syncPushClientsHandler(req, res) {
  try {
    const result = await pushAllClientsToDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'CLIENT',
      summary: `${req.user.nombre} envió ${result.pushed}/${result.total} clientes hacia Dolibarr (${result.contactsSynced} contactos)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/clients/sync-pull ───────────────
export async function syncPullClientsHandler(req, res) {
  try {
    const result = await pullClientsFromDolibarr(req.user.id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'CLIENT',
      summary: `${req.user.nombre} importó clientes desde Dolibarr (${result.created} nuevos, ${result.updated} actualizados, ${result.contactsSynced} contactos)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/quotes/:id/push ─────────────────
export async function pushQuoteHandler(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const result = await pushQuoteToDolibarr(id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'QUOTE',
      entityId: id,
      summary: `${req.user.nombre} envió presupuesto #${id} a Dolibarr (#${result.dolibarrId}, ${result.linesAdded} líneas)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/projects/:id/push ───────────────
export async function pushProjectHandler(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const result = await pushProjectToDolibarr(id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PROJECT',
      entityId: id,
      projectId: id,
      summary: `${req.user.nombre} envió proyecto #${id} a Dolibarr (#${result.dolibarrId})`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/quotes/sync-pull ────────────────
export async function syncPullQuotesHandler(req, res) {
  try {
    const result = await pullQuotesFromDolibarr({ userId: req.user.id });

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'QUOTE',
      summary: `${req.user.nombre} importó presupuestos desde Dolibarr (+${result.created} nuevos, ${result.updated} actualizados)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/quotes/sync-push ────────────────
export async function syncPushQuotesHandler(req, res) {
  try {
    const result = await pushAllQuotesToDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'QUOTE',
      summary: `${req.user.nombre} envió ${result.pushed}/${result.total} presupuestos a Dolibarr`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/projects/sync-push ──────────────
export async function syncPushProjectsHandler(req, res) {
  try {
    const result = await pushAllProjectsToDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PROJECT',
      summary: `${req.user.nombre} envió ${result.pushed}/${result.total} proyectos a Dolibarr`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/projects/sync-pull ──────────────
export async function syncPullProjectsHandler(req, res) {
  try {
    const result = await pullProjectsFromDolibarr(req.user.id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PROJECT',
      summary: `${req.user.nombre} importó proyectos desde Dolibarr (+${result.created} nuevos, ${result.updated} actualizados${result.restored ? `, ${result.restored} restaurados` : ''}, ${result.skipped.length} omitidos)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/catalog/sync-push ───────────────
export async function syncPushCatalogHandler(req, res) {
  try {
    const batchSize = Math.min(200, Math.max(10, parseInt(req.body?.batchSize, 10) || 150));
    const result = await pushAllCatalogToDolibarr({ batchSize });

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PRODUCT',
      summary: `${req.user.nombre} envió catálogo a Dolibarr (+${result.productsPushed} prod, +${result.servicesPushed} serv, restantes: ${result.remaining})`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/tasks/sync-pull ─────────────────
export async function syncPullTasksHandler(req, res) {
  try {
    const projectId = req.body?.projectId ? parseInt(req.body.projectId, 10) : null;
    const result = await pullTasksFromDolibarr({
      projectId: projectId && !Number.isNaN(projectId) ? projectId : null,
    });

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PROJECT_TASK',
      summary: `${req.user.nombre} importó tareas desde Dolibarr (+${result.created} nuevas, ${result.updated} actualizadas)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/tasks/sync-push ─────────────────
export async function syncPushTasksHandler(req, res) {
  try {
    const projectId = req.body?.projectId ? parseInt(req.body.projectId, 10) : null;
    const result = await pushAllTasksToDolibarr({
      projectId: projectId && !Number.isNaN(projectId) ? projectId : null,
    });

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PROJECT_TASK',
      summary: `${req.user.nombre} envió tareas a Dolibarr (${result.pushed}/${result.total})`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/catalog/sync-pull ───────────────
export async function syncPullCatalogHandler(req, res) {
  try {
    const result = await pullCatalogFromDolibarr(req.user.id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'PRODUCT',
      summary: `${req.user.nombre} importó catálogo desde Dolibarr (+${result.productsCreated} prod, +${result.servicesCreated} serv)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/suppliers/sync-pull ────────────
export async function syncPullSuppliersHandler(req, res) {
  try {
    const result = await pullSuppliersFromDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'SUPPLIER',
      summary: `${req.user.nombre} importó proveedores desde Dolibarr (${result.created} nuevos, ${result.updated} actualizados)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/suppliers/sync-push ────────────
export async function syncPushSuppliersHandler(req, res) {
  try {
    const result = await pushAllSuppliersToDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'SUPPLIER',
      summary: `${req.user.nombre} envió ${result.pushed}/${result.total} proveedores a Dolibarr`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/invoices/sync-pull ──────────────
export async function syncPullInvoicesHandler(req, res) {
  try {
    const rawProjectId = req.body?.projectId ? parseInt(req.body.projectId, 10) : null;
    const projectId = rawProjectId && !Number.isNaN(rawProjectId) ? rawProjectId : null;
    const result = await pullInvoicesFromDolibarr({ userId: req.user.id, projectId });

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'INVOICE',
      projectId,
      summary: `${req.user.nombre} importó facturas desde Dolibarr (+${result.created} nuevas, ${result.updated} actualizadas, ${result.skippedWithoutProject} omitidas sin proyecto)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/invoices/sync-push ──────────────
export async function syncPushInvoicesHandler(req, res) {
  try {
    const result = await pushAllInvoicesToDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'INVOICE',
      summary: `${req.user.nombre} envió ${result.pushed}/${result.total} facturas a Dolibarr`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/invoices/:id/push ───────────────
export async function pushInvoiceHandler(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const result = await pushInvoiceToDolibarr(id);

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'INVOICE',
      entityId: id,
      summary: `${req.user.nombre} envió factura #${id} (${result.direction}) a Dolibarr (#${result.dolibarrId})`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/users/sync-pull ─────────────────
export async function syncPullUsersHandler(req, res) {
  try {
    const result = await pullUsersFromDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'USER',
      summary: `${req.user.nombre} importó usuarios desde Dolibarr (+${result.created} nuevos, ${result.updated} vinculados)`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

// ── POST /api/dolibarr/users/sync-push ─────────────────
export async function syncPushUsersHandler(req, res) {
  try {
    const result = await pushAllUsersToDolibarr();

    await logAudit(req, {
      action: 'SYNC',
      entityType: 'USER',
      summary: `${req.user.nombre} envió ${result.pushed}/${result.total} usuarios a Dolibarr`,
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}
