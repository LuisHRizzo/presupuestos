import prisma from '../lib/prisma.js';
import { canViewRealCosts, round2 } from '../lib/pricing.js';
import { diffFields, logAudit } from '../lib/audit.js';
import { assertProjectUnlocked, requireCriticalConfirmation } from '../lib/security.js';
import { syncDefaultProjectCommissions } from './commissionController.js';
import { pushProjectToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';
import {
  DEFAULT_PHASES,
  PROJECT_STATUSES,
  canAccessProject,
  computeProjectMetrics,
  generateNextProjectCode,
  projectScopeForUser,
} from '../lib/projectHelpers.js';
import {
  createProjectSchema,
  resolveProjectCreationInputs,
  updateProjectSchema,
} from '../lib/projectCreationHelper.js';

export {
  applyProjectTemplate,
  createPhase,
  deletePhase,
  getResourceLoad,
  updatePhase,
} from './projectPhaseController.js';
export {
  createTask,
  deleteTask,
  deleteTaskTimeLog,
  listMyTasks,
  logTaskTime,
  updateTask,
} from './projectTaskController.js';
export { createMaterial, deleteMaterial, updateMaterial } from './projectMaterialController.js';
export { toggleProjectLock, updateProjectActivation } from './projectGovernanceController.js';

// ── GET /api/projects ──────────────────────────────────
export async function listProjects(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const clientId = req.query.clientId ? parseInt(req.query.clientId, 10) : null;
    const pmId = req.query.pmId ? parseInt(req.query.pmId, 10) : null;
    const isAdmin = req.user.role === 'ADMIN';
    const isPrivileged = canViewRealCosts(req.user.role);

    const where = {
      ...projectScopeForUser(req.user),
      ...(PROJECT_STATUSES.includes(status) ? { status } : {}),
      ...(clientId && !Number.isNaN(clientId) ? { clientId } : {}),
      ...(isPrivileged && pmId && !Number.isNaN(pmId) ? { pmId } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
              { client: { nombre: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const items = await prisma.project.findMany({
      where,
      include: {
        client: { select: { id: true, nombre: true } },
        pm: { select: { id: true, nombre: true, email: true } },
        opportunity: { select: { id: true, title: true } },
        quote: { select: { id: true, numero: true, version: true } },
        tasks: { select: { id: true, status: true, progressPct: true, loggedHours: true } },
        materials: { select: { id: true, status: true } },
        commissions: {
          ...(isAdmin ? {} : { where: { userId: req.user.id } }),
          select: {
            id: true,
            userId: true,
            personName: true,
            roleLabel: true,
            commissionPct: true,
            baseAmount: true,
            commissionAmount: true,
            paidAmount: true,
            currency: true,
            status: true,
            user: { select: { id: true, nombre: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const formatted = items.map((p) => {
      const metrics = computeProjectMetrics(p);
      const { tasks: _tasks, materials: _materials, ...rest } = p;
      return { ...rest, metrics };
    });

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/projects/:id ──────────────────────────────
export async function getProject(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        client: {
          select: { id: true, nombre: true, telefono: true, email: true, direccion: true },
        },
        pm: { select: { id: true, nombre: true, email: true, role: true } },
        opportunity: {
          select: {
            id: true,
            title: true,
            stage: true,
            purchaseOrderNumber: true,
            hasPurchaseOrder: true,
            preventa: {
              include: { completedBy: { select: { id: true, nombre: true } } },
            },
          },
        },
        quote: {
          select: {
            id: true,
            numero: true,
            version: true,
            status: true,
            total: true,
            currency: true,
          },
        },
        phases: { orderBy: [{ order: 'asc' }, { id: 'asc' }] },
        tasks: {
          orderBy: [{ order: 'asc' }, { id: 'asc' }],
          include: {
            assignee: { select: { id: true, nombre: true, role: true } },
            phase: { select: { id: true, name: true } },
            timeLogs: {
              orderBy: { date: 'desc' },
              include: { user: { select: { id: true, nombre: true } } },
            },
          },
        },
        materials: {
          orderBy: { id: 'asc' },
          include: { supplier: { select: { id: true, nombre: true } } },
        },
        commissions: {
          ...(req.user.role === 'ADMIN' ? {} : { where: { userId: req.user.id } }),
          select: { id: true, userId: true },
        },
      },
    });

    if (!project || project.deletedAt)
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    if (!canAccessProject(project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para ver este proyecto.' });
    }

    res.json({
      ...project,
      metrics: computeProjectMetrics(project),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/projects ─────────────────────────────────
export async function createProject(req, res) {
  try {
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }
    const data = parsed.data;
    const resolved = await resolveProjectCreationInputs(data);
    if (resolved.errorStatus) {
      return res.status(resolved.errorStatus).json({ error: resolved.errorMessage });
    }
    const {
      sourceQuote,
      targetOppId,
      resolvedClientId,
      resolvedName,
      resolvedCurrency,
      resolvedBudget,
      resolvedScope,
      resolvedOutOfScope,
      resolvedEstimatedHours,
      materialsToCreate,
    } = resolved;

    const created = await prisma.$transaction(async (tx) => {
      const code = await generateNextProjectCode(tx);
      return tx.project.create({
        data: {
          code,
          name: resolvedName,
          description: data.description || null,
          status: data.status,
          clientId: resolvedClientId,
          opportunityId: targetOppId,
          quoteId: sourceQuote?.id ?? null,
          pmId: data.pmId || req.user.id,
          currency: resolvedCurrency,
          saleMode: data.saleMode || sourceQuote?.modalidad || 'IOTEC',
          budgetAmount: resolvedBudget,
          estimatedHours: resolvedEstimatedHours,
          iibbRatePct: data.iibbRatePct ?? 3.5,
          scope: resolvedScope,
          outOfScope: resolvedOutOfScope,
          startDate: data.startDate ?? null,
          targetEndDate: data.targetEndDate ?? null,
          ...(data.createDefaultPhases ? { phases: { create: DEFAULT_PHASES } } : {}),
          ...(materialsToCreate.length > 0 ? { materials: { create: materialsToCreate } } : {}),
        },
        include: {
          client: { select: { id: true, nombre: true } },
          pm: { select: { id: true, nombre: true, email: true } },
          phases: { orderBy: { order: 'asc' } },
          materials: true,
          tasks: true,
        },
      });
    });

    await syncDefaultProjectCommissions(created.id);

    res.status(201).json({
      ...created,
      metrics: computeProjectMetrics(created),
    });
    runAutoSyncToDolibarr(`project:${created.id}`, () => pushProjectToDolibarr(created.id));
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'PROJECT',
      entityId: created.id,
      entityLabel: created.code,
      projectId: created.id,
      opportunityId: created.opportunityId ?? null,
      summary: `${req.user.nombre} creó el proyecto ${created.code} — "${created.name}"`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/projects/:id ────────────────────────────
export async function updateProject(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.project.findUnique({
      where: { id },
      include: {
        tasks: { select: { assigneeId: true } },
        commissions: { select: { userId: true } },
      },
    });
    if (!existing || existing.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }
    if (!canAccessProject(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar este proyecto.' });
    }
    if (existing.isLocked) {
      return res.status(423).json({
        error:
          'El proyecto está bloqueado administrativamente. Un administrador debe desbloquearlo para editar.',
      });
    }

    const parsed = updateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    if (d.exchangeRate !== undefined && req.user.role !== 'ADMIN') {
      return res.status(403).json({
        error:
          'Solo un administrador puede modificar el tipo de cambio de referencia del proyecto.',
      });
    }
    if (
      d.status === 'EN_OBRA' &&
      (d.saleMode ?? existing.saleMode) === 'IOTEC' &&
      !existing.activationCompleted
    ) {
      return res.status(400).json({
        error:
          'Completá primero el Checklist de Activación "Listo para Obra" antes de pasar a En Obra (o cambiá la modalidad a Venta Rápida).',
      });
    }

    const updated = await prisma.project.update({
      where: { id },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.description !== undefined ? { description: d.description || null } : {}),
        ...(d.status !== undefined ? { status: d.status } : {}),
        ...(d.saleMode !== undefined ? { saleMode: d.saleMode } : {}),
        ...(d.pmId !== undefined ? { pmId: d.pmId } : {}),
        ...(d.currency !== undefined ? { currency: d.currency } : {}),
        ...(d.exchangeRate !== undefined
          ? { exchangeRate: d.exchangeRate === null ? null : round2(d.exchangeRate) }
          : {}),
        ...(d.budgetAmount !== undefined ? { budgetAmount: round2(d.budgetAmount) } : {}),
        ...(d.estimatedHours !== undefined ? { estimatedHours: round2(d.estimatedHours) } : {}),
        ...(d.iibbRatePct !== undefined ? { iibbRatePct: round2(d.iibbRatePct) } : {}),
        ...(d.gananciasRatePct !== undefined
          ? { gananciasRatePct: round2(d.gananciasRatePct) }
          : {}),
        ...(d.scope !== undefined ? { scope: d.scope || null } : {}),
        ...(d.outOfScope !== undefined ? { outOfScope: d.outOfScope || null } : {}),
        ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
        ...(d.targetEndDate !== undefined ? { targetEndDate: d.targetEndDate } : {}),
        ...(d.actualEndDate !== undefined ? { actualEndDate: d.actualEndDate } : {}),
        ...(d.status === 'ENTREGADO' && !existing.actualEndDate && d.actualEndDate === undefined
          ? { actualEndDate: new Date() }
          : {}),
      },
    });

    res.json(updated);
    await logAudit(req, {
      action: d.status && d.status !== existing.status ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'PROJECT',
      entityId: updated.id,
      entityLabel: updated.code,
      projectId: updated.id,
      summary: `${req.user.nombre} actualizó el proyecto ${updated.code}`,
      changes: diffFields(existing, updated, [
        'name',
        'status',
        'pmId',
        'iibbRatePct',
        'gananciasRatePct',
        'estimatedHours',
        'startDate',
        'targetEndDate',
      ]),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/projects/:id (Soft-delete con contraseña) ──
export async function deleteProject(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await assertProjectUnlocked(id, res);
    if (!existing) return;

    const conf = await requireCriticalConfirmation(req, res);
    if (!conf) return;

    await prisma.project.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: req.user.id,
        deletionReason: conf.justification,
      },
    });
    await logAudit(req, {
      action: 'DELETE',
      entityType: 'PROJECT',
      entityId: id,
      entityLabel: existing.code,
      projectId: id,
      summary: `${req.user.nombre} envió a papelera el proyecto ${existing.code} — "${existing.name}" (${conf.justification})`,
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
