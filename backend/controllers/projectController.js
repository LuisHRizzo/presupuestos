import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts, round2 } from '../lib/pricing.js';
import { diffFields, logAudit } from '../lib/audit.js';
import { assertProjectUnlocked, requireCriticalConfirmation } from '../lib/security.js';

const PROJECT_STATUSES = [
  'PLANIFICACION',
  'COMPRAS_ACOPIO',
  'EN_OBRA',
  'PUESTA_EN_MARCHA',
  'ENTREGADO',
  'EN_GARANTIA',
  'PAUSADO',
];

const TASK_STATUSES = ['PENDIENTE', 'EN_PROGRESO', 'BLOQUEADA', 'COMPLETADA'];
const TASK_PRIORITIES = ['BAJA', 'MEDIA', 'ALTA', 'URGENTE'];
const MATERIAL_STATUSES = ['PENDIENTE', 'PEDIDO', 'EN_DEPOSITO', 'EN_OBRA', 'ENTREGADO'];
const CURRENCIES = ['USD', 'ARS'];

const DEFAULT_PHASES = [
  { name: '1. Ingeniería y Relevamiento', order: 1, isMilestone: false },
  { name: '2. Compras y Acopio', order: 2, isMilestone: false },
  { name: '3. Instalación y Cableado', order: 3, isMilestone: false },
  { name: '4. Configuración y Puesta en Marcha', order: 4, isMilestone: false },
  { name: '5. Entrega y Cierre', order: 5, isMilestone: true },
];

const optionalDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val.trim() === '') return null;
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return 'INVALID_DATE';
    return d;
  })
  .refine((val) => val !== 'INVALID_DATE', { message: 'Formato de fecha inválido.' });

const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del proyecto es requerido').optional(),
  description: z.string().trim().nullable().optional(),
  status: z.enum(PROJECT_STATUSES).default('PLANIFICACION'),
  clientId: z.coerce.number().int().positive().optional(),
  opportunityId: z.coerce.number().int().positive().nullable().optional(),
  quoteId: z.coerce.number().int().positive().nullable().optional(),
  pmId: z.coerce.number().int().positive().optional(),
  currency: z.enum(CURRENCIES).optional(),
  saleMode: z.enum(['IOTEC', 'VENTA_RAPIDA']).optional(),
  budgetAmount: z.coerce.number().min(0).optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  iibbRatePct: z.coerce.number().min(0).max(20).optional(),
  gananciasRatePct: z.coerce.number().min(0).max(60).optional(),
  scope: z.string().trim().nullable().optional(),
  outOfScope: z.string().trim().nullable().optional(),
  startDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  createDefaultPhases: z.boolean().default(true),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(2).optional(),
  description: z.string().trim().nullable().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  pmId: z.coerce.number().int().positive().optional(),
  currency: z.enum(CURRENCIES).optional(),
  saleMode: z.enum(['IOTEC', 'VENTA_RAPIDA']).optional(),
  budgetAmount: z.coerce.number().min(0).optional(),
  estimatedHours: z.coerce.number().min(0).optional(),
  iibbRatePct: z.coerce.number().min(0).max(20).optional(),
  gananciasRatePct: z.coerce.number().min(0).max(60).optional(),
  scope: z.string().trim().nullable().optional(),
  outOfScope: z.string().trim().nullable().optional(),
  startDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  actualEndDate: optionalDateSchema,
});

const phaseSchema = z.object({
  name: z.string().trim().min(2, 'El nombre de la fase es requerido'),
  order: z.coerce.number().int().min(0).default(0),
  isMilestone: z.boolean().default(false),
  startDate: optionalDateSchema,
  endDate: optionalDateSchema,
});

const updatePhaseSchema = phaseSchema.partial();

const createTaskSchema = z.object({
  phaseId: z.coerce.number().int().positive().nullable().optional(),
  title: z.string().trim().min(2, 'El título de la tarea es requerido'),
  description: z.string().trim().nullable().optional(),
  status: z.enum(TASK_STATUSES).default('PENDIENTE'),
  priority: z.enum(TASK_PRIORITIES).default('MEDIA'),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  dependsOnTaskId: z.coerce.number().int().positive().nullable().optional(),
  startDate: optionalDateSchema,
  dueDate: optionalDateSchema,
  progressPct: z.coerce.number().int().min(0).max(100).default(0),
  estimatedHours: z.coerce.number().min(0).default(0),
  order: z.coerce.number().int().min(0).default(0),
});

const updateTaskSchema = createTaskSchema.partial().extend({
  cascadeDependents: z.boolean().optional(),
});

const applyTemplateSchema = z.object({
  templateKey: z.enum(['CCTV_ESTANDAR', 'CONTROL_ACCESOS', 'DOMOTICA']),
  startDate: optionalDateSchema,
});

const GANTT_TEMPLATES = {
  CCTV_ESTANDAR: {
    label: 'Instalación CCTV Estándar',
    phases: [
      {
        name: '1. Relevamiento y Planificación',
        isMilestone: false,
        tasks: [
          { title: 'Relevamiento en obra y plano de cámaras', offsetDays: 0, durationDays: 2, estimatedHours: 6 },
          { title: 'Definición de racks, NVR y canalizaciones', offsetDays: 2, durationDays: 1, estimatedHours: 4, dependsOnPrev: true },
        ],
      },
      {
        name: '2. Canalización y Cableado',
        isMilestone: false,
        tasks: [
          { title: 'Tendido de cañería y bandejas', offsetDays: 3, durationDays: 3, estimatedHours: 16, dependsOnPrev: true },
          { title: 'Tendido UTP / Fibra óptica y etiquetado', offsetDays: 6, durationDays: 3, estimatedHours: 16, dependsOnPrev: true },
        ],
      },
      {
        name: '3. Montaje y Configuración',
        isMilestone: false,
        tasks: [
          { title: 'Montaje de cámaras, fuentes y rack', offsetDays: 9, durationDays: 2, estimatedHours: 12, dependsOnPrev: true },
          { title: 'Configuración NVR, red y acceso remoto', offsetDays: 11, durationDays: 2, estimatedHours: 8, dependsOnPrev: true },
        ],
      },
      {
        name: '4. Entrega y Capacitación',
        isMilestone: true,
        tasks: [
          { title: 'Pruebas finales, capacitación y acta de entrega', offsetDays: 13, durationDays: 1, estimatedHours: 4, dependsOnPrev: true },
        ],
      },
    ],
  },
  CONTROL_ACCESOS: {
    label: 'Control de Accesos',
    phases: [
      {
        name: '1. Ingeniería y Puertas',
        isMilestone: false,
        tasks: [
          { title: 'Relevamiento de aberturas y cerraduras', offsetDays: 0, durationDays: 2, estimatedHours: 6 },
          { title: 'Replanteo de lectoras, pulsadores y fuentes', offsetDays: 2, durationDays: 1, estimatedHours: 4, dependsOnPrev: true },
        ],
      },
      {
        name: '2. Cableado e Instalación Física',
        isMilestone: false,
        tasks: [
          { title: 'Cableado de datos y alimentación 12V', offsetDays: 3, durationDays: 3, estimatedHours: 16, dependsOnPrev: true },
          { title: 'Montaje de electroimanes, pestillos y lectoras', offsetDays: 6, durationDays: 3, estimatedHours: 16, dependsOnPrev: true },
        ],
      },
      {
        name: '3. Software y Puesta en Marcha',
        isMilestone: true,
        tasks: [
          { title: 'Alta de usuarios, horarios y pruebas de apertura', offsetDays: 9, durationDays: 2, estimatedHours: 8, dependsOnPrev: true },
        ],
      },
    ],
  },
  DOMOTICA: {
    label: 'Proyecto de Domótica',
    phases: [
      {
        name: '1. Diseño y Tableros',
        isMilestone: false,
        tasks: [
          { title: 'Relevamiento de circuitos y escenas', offsetDays: 0, durationDays: 3, estimatedHours: 8 },
          { title: 'Armado y testeo de tablero domótico', offsetDays: 3, durationDays: 3, estimatedHours: 16, dependsOnPrev: true },
        ],
      },
      {
        name: '2. Instalación en Obra',
        isMilestone: false,
        tasks: [
          { title: 'Cableado de actuadores, teclas y sensores', offsetDays: 6, durationDays: 4, estimatedHours: 24, dependsOnPrev: true },
          { title: 'Montaje de tableros y equipos Wi-Fi/Zigbee', offsetDays: 10, durationDays: 2, estimatedHours: 12, dependsOnPrev: true },
        ],
      },
      {
        name: '3. Programación y Escenas',
        isMilestone: true,
        tasks: [
          { title: 'Programación de escenas, app móvil y entrega', offsetDays: 12, durationDays: 3, estimatedHours: 12, dependsOnPrev: true },
        ],
      },
    ],
  },
};

const timeLogSchema = z.object({
  hours: z.coerce.number().positive('Las horas deben ser mayores a 0').max(24),
  date: optionalDateSchema,
  notes: z.string().trim().max(500).nullable().optional(),
});

const createMaterialSchema = z.object({
  productId: z.coerce.number().int().positive().nullable().optional(),
  codigo: z.string().trim().max(80).nullable().optional(),
  descripcion: z.string().trim().min(2, 'La descripción del material es requerida'),
  cantidad: z.coerce.number().int().min(1).default(1),
  unidad: z.string().trim().max(40).nullable().optional(),
  supplierId: z.coerce.number().int().positive().nullable().optional(),
  status: z.enum(MATERIAL_STATUSES).default('PENDIENTE'),
  expectedAt: optionalDateSchema,
  notes: z.string().trim().max(500).nullable().optional(),
});

const updateMaterialSchema = createMaterialSchema.partial();

async function generateNextProjectCode(tx) {
  const year = new Date().getFullYear();
  const prefix = `PRY-${year}-`;
  const last = await tx.project.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: 'desc' },
    select: { code: true },
  });
  let nextNum = 1;
  if (last?.code) {
    const numPart = parseInt(last.code.replace(prefix, ''), 10);
    if (!Number.isNaN(numPart)) nextNum = numPart + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

function estimateHoursFromServiceItem(item) {
  const qty = Number(item.cantidad || 1);
  const unit = String(item.unidad || '').toLowerCase();
  if (unit.includes('media')) return qty * 4;
  if (unit.includes('jornada')) return qty * 8;
  if (unit.includes('hora')) return qty;
  return qty * 4;
}

function computeProjectMetrics(project) {
  const tasks = project.tasks || [];
  const materials = project.materials || [];
  const tasksTotal = tasks.length;
  const tasksCompleted = tasks.filter((t) => t.status === 'COMPLETADA').length;
  const progressPct =
    tasksTotal > 0
      ? Math.round(tasks.reduce((acc, t) => acc + (t.progressPct ?? 0), 0) / tasksTotal)
      : 0;
  const loggedHours = round2(tasks.reduce((acc, t) => acc + Number(t.loggedHours || 0), 0));
  const materialsTotal = materials.length;
  const materialsReady = materials.filter(
    (m) => m.status === 'EN_OBRA' || m.status === 'ENTREGADO',
  ).length;

  return {
    tasksTotal,
    tasksCompleted,
    progressPct,
    loggedHours,
    materialsTotal,
    materialsReady,
  };
}

function canAccessProject(project, user) {
  if (canViewRealCosts(user.role)) return true;
  if (project.pmId === user.id) return true;
  return (project.tasks || []).some((t) => t.assigneeId === user.id);
}

// ── GET /api/projects/my-tasks ─────────────────────────
export async function listMyTasks(req, res) {
  try {
    const isPrivileged = canViewRealCosts(req.user.role);
    const showAll = isPrivileged && req.query.all === 'true';
    const status = String(req.query.status || '').trim();
    const assigneeIdParam = req.query.assigneeId ? parseInt(req.query.assigneeId, 10) : null;

    const where = {
      project: { deletedAt: null },
      ...(showAll
        ? assigneeIdParam && !Number.isNaN(assigneeIdParam)
          ? { assigneeId: assigneeIdParam }
          : {}
        : { assigneeId: req.user.id }),
      ...(TASK_STATUSES.includes(status) ? { status } : {}),
    };

    const tasks = await prisma.projectTask.findMany({
      where,
      include: {
        project: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            client: { select: { id: true, nombre: true } },
          },
        },
        phase: { select: { id: true, name: true } },
        assignee: { select: { id: true, nombre: true, email: true } },
        _count: { select: { timeLogs: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { updatedAt: 'desc' }],
    });

    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/projects ──────────────────────────────────
export async function listProjects(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const clientId = req.query.clientId ? parseInt(req.query.clientId, 10) : null;
    const pmId = req.query.pmId ? parseInt(req.query.pmId, 10) : null;
    const isPrivileged = canViewRealCosts(req.user.role);

    const where = {
      deletedAt: null,
      ...(isPrivileged
        ? {}
        : {
            OR: [{ pmId: req.user.id }, { tasks: { some: { assigneeId: req.user.id } } }],
          }),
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
        client: { select: { id: true, nombre: true, telefono: true, email: true, direccion: true } },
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
        quote: { select: { id: true, numero: true, version: true, status: true, total: true, currency: true } },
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
      },
    });

    if (!project || project.deletedAt) return res.status(404).json({ error: 'Proyecto no encontrado.' });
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

    // Resolver quote y opportunity si fueron enviados
    let sourceQuote = null;
    if (data.quoteId) {
      sourceQuote = await prisma.quote.findUnique({
        where: { id: data.quoteId },
        include: { items: true },
      });
      if (!sourceQuote) return res.status(404).json({ error: 'Presupuesto no encontrado.' });
    }

    let sourceOpportunity = null;
    const targetOppId = data.opportunityId ?? sourceQuote?.opportunityId ?? null;
    if (targetOppId) {
      sourceOpportunity = await prisma.opportunity.findUnique({
        where: { id: targetOppId },
        include: {
          quotes: {
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
            include: { items: true },
          },
        },
      });
      if (!sourceOpportunity) return res.status(404).json({ error: 'Oportunidad no encontrada.' });

      if (!sourceQuote && sourceOpportunity.quotes.length > 0) {
        sourceQuote =
          sourceOpportunity.quotes.find((q) => q.status === 'APPROVED') ||
          sourceOpportunity.quotes[0];
      }
    }

    const resolvedClientId =
      data.clientId || sourceQuote?.clientId || sourceOpportunity?.clientId || null;
    if (!resolvedClientId) {
      return res.status(400).json({ error: 'El cliente es requerido para crear el proyecto.' });
    }

    const resolvedName =
      data.name ||
      sourceQuote?.projectName ||
      sourceOpportunity?.title ||
      'Proyecto sin título';

    const resolvedCurrency =
      data.currency || sourceQuote?.currency || sourceOpportunity?.currency || 'USD';

    const resolvedBudget =
      data.budgetAmount !== undefined
        ? round2(data.budgetAmount)
        : round2(sourceQuote?.total ?? sourceOpportunity?.estimatedAmount ?? 0);

    const resolvedScope = data.scope !== undefined ? data.scope : sourceQuote?.scope ?? null;
    const resolvedOutOfScope =
      data.outOfScope !== undefined ? data.outOfScope : sourceQuote?.outOfScope ?? null;

    // Calcular horas estimadas y materiales desde quote si existen
    let resolvedEstimatedHours = data.estimatedHours ?? 0;
    const materialsToCreate = [];

    if (sourceQuote?.items?.length) {
      if (data.estimatedHours === undefined) {
        resolvedEstimatedHours = round2(
          sourceQuote.items
            .filter((it) => it.itemType === 'SERVICE')
            .reduce((acc, it) => acc + estimateHoursFromServiceItem(it), 0),
        );
      }

      const productIds = sourceQuote.items
        .map((it) => it.productId)
        .filter((pid) => Boolean(pid));

      const [products, suppliers] = await Promise.all([
        productIds.length > 0
          ? prisma.product.findMany({
              where: { id: { in: productIds } },
              select: { id: true, proveedor: true },
            })
          : Promise.resolve([]),
        prisma.supplier.findMany({
          where: { activo: true },
          select: { id: true, nombre: true },
        }),
      ]);

      const productProviderMap = new Map(products.map((p) => [p.id, p.proveedor]));
      const supplierMap = new Map(
        suppliers.map((s) => [s.nombre.trim().toUpperCase(), s.id]),
      );

      for (const item of sourceQuote.items) {
        if (item.itemType === 'PRODUCT') {
          const provName = item.productId ? productProviderMap.get(item.productId) : null;
          const matchedSupplierId = provName
            ? supplierMap.get(String(provName).trim().toUpperCase()) ?? null
            : null;
          materialsToCreate.push({
            productId: item.productId ?? null,
            codigo: item.codigo || null,
            descripcion: item.descripcion,
            cantidad: item.cantidad || 1,
            unidad: item.unidad || 'u',
            supplierId: matchedSupplierId,
            status: 'PENDIENTE',
          });
        }
      }
    }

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
          ...(materialsToCreate.length > 0
            ? { materials: { create: materialsToCreate } }
            : {}),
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

    res.status(201).json({
      ...created,
      metrics: computeProjectMetrics(created),
    });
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

    const existing = await prisma.project.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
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
        ...(d.budgetAmount !== undefined ? { budgetAmount: round2(d.budgetAmount) } : {}),
        ...(d.estimatedHours !== undefined ? { estimatedHours: round2(d.estimatedHours) } : {}),
        ...(d.iibbRatePct !== undefined ? { iibbRatePct: round2(d.iibbRatePct) } : {}),
        ...(d.gananciasRatePct !== undefined ? { gananciasRatePct: round2(d.gananciasRatePct) } : {}),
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

// ── FASES ──────────────────────────────────────────────
export async function createPhase(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = phaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const phase = await prisma.projectPhase.create({
      data: {
        projectId,
        name: parsed.data.name,
        order: parsed.data.order,
        isMilestone: parsed.data.isMilestone,
        startDate: parsed.data.startDate ?? null,
        endDate: parsed.data.endDate ?? null,
      },
    });
    res.status(201).json(phase);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updatePhase(req, res) {
  try {
    const phaseId = parseInt(req.params.phaseId, 10);
    if (Number.isNaN(phaseId)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = updatePhaseSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const updated = await prisma.projectPhase.update({
      where: { id: phaseId },
      data: {
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.order !== undefined ? { order: d.order } : {}),
        ...(d.isMilestone !== undefined ? { isMilestone: d.isMilestone } : {}),
        ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
        ...(d.endDate !== undefined ? { endDate: d.endDate } : {}),
      },
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deletePhase(req, res) {
  try {
    const phaseId = parseInt(req.params.phaseId, 10);
    if (Number.isNaN(phaseId)) return res.status(400).json({ error: 'ID inválido.' });
    await prisma.projectPhase.delete({ where: { id: phaseId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── TAREAS ─────────────────────────────────────────────
export async function createTask(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const task = await prisma.projectTask.create({
      data: {
        projectId,
        phaseId: d.phaseId ?? null,
        title: d.title,
        description: d.description || null,
        status: d.status,
        priority: d.priority,
        assigneeId: d.assigneeId ?? null,
        dependsOnTaskId: d.dependsOnTaskId ?? null,
        startDate: d.startDate ?? null,
        dueDate: d.dueDate ?? null,
        progressPct: d.status === 'COMPLETADA' ? 100 : d.progressPct,
        estimatedHours: round2(d.estimatedHours),
        order: d.order,
      },
      include: {
        assignee: { select: { id: true, nombre: true, role: true } },
        phase: { select: { id: true, name: true } },
      },
    });
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'TASK',
      entityId: task.id,
      entityLabel: task.title,
      projectId,
      summary: `${req.user.nombre} creó la tarea "${task.title}"${task.assignee ? ` (asignada a ${task.assignee.nombre})` : ''}`,
    });
    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updateTask(req, res) {
  try {
    const taskId = parseInt(req.params.taskId, 10);
    if (Number.isNaN(taskId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectTask.findUnique({ where: { id: taskId } });
    if (!existing) return res.status(404).json({ error: 'Tarea no encontrada.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;

    const isPrivileged = canViewRealCosts(req.user.role);
    if (!isPrivileged && existing.assigneeId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para editar esta tarea.' });
    }

    const parsed = updateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    if (d.dependsOnTaskId !== undefined && d.dependsOnTaskId !== null) {
      if (d.dependsOnTaskId === taskId) {
        return res.status(400).json({ error: 'Una tarea no puede depender de sí misma.' });
      }
      const depTask = await prisma.projectTask.findUnique({
        where: { id: d.dependsOnTaskId },
        select: { projectId: true },
      });
      if (!depTask || depTask.projectId !== existing.projectId) {
        return res.status(400).json({ error: 'La tarea predecesora debe pertenecer al mismo proyecto.' });
      }
    }

    let nextProgress = d.progressPct;
    if (d.status === 'COMPLETADA' && nextProgress === undefined) {
      nextProgress = 100;
    } else if (d.status === 'PENDIENTE' && nextProgress === undefined) {
      nextProgress = 0;
    }

    const payload = isPrivileged
      ? {
          ...(d.phaseId !== undefined ? { phaseId: d.phaseId } : {}),
          ...(d.title !== undefined ? { title: d.title } : {}),
          ...(d.description !== undefined ? { description: d.description || null } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.priority !== undefined ? { priority: d.priority } : {}),
          ...(d.assigneeId !== undefined ? { assigneeId: d.assigneeId } : {}),
          ...(d.dependsOnTaskId !== undefined ? { dependsOnTaskId: d.dependsOnTaskId } : {}),
          ...(d.startDate !== undefined ? { startDate: d.startDate } : {}),
          ...(d.dueDate !== undefined ? { dueDate: d.dueDate } : {}),
          ...(nextProgress !== undefined ? { progressPct: nextProgress } : {}),
          ...(d.estimatedHours !== undefined ? { estimatedHours: round2(d.estimatedHours) } : {}),
          ...(d.order !== undefined ? { order: d.order } : {}),
        }
      : {
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(nextProgress !== undefined ? { progressPct: nextProgress } : {}),
        };

    const updated = await prisma.$transaction(async (tx) => {
      const mainUpdated = await tx.projectTask.update({
        where: { id: taskId },
        data: payload,
        include: {
          assignee: { select: { id: true, nombre: true, role: true } },
          phase: { select: { id: true, name: true } },
        },
      });

      if (isPrivileged && d.cascadeDependents && mainUpdated.dueDate) {
        const allTasks = await tx.projectTask.findMany({
          where: { projectId: existing.projectId },
          select: { id: true, dependsOnTaskId: true, startDate: true, dueDate: true },
        });
        const taskMap = new Map(allTasks.map((t) => [t.id, { ...t }]));
        taskMap.set(mainUpdated.id, {
          id: mainUpdated.id,
          dependsOnTaskId: mainUpdated.dependsOnTaskId,
          startDate: mainUpdated.startDate,
          dueDate: mainUpdated.dueDate,
        });

        const queue = [mainUpdated.id];
        const visited = new Set([mainUpdated.id]);

        while (queue.length > 0) {
          const predId = queue.shift();
          const pred = taskMap.get(predId);
          if (!pred?.dueDate) continue;

          for (const candidate of taskMap.values()) {
            if (candidate.dependsOnTaskId !== predId || visited.has(candidate.id)) continue;
            visited.add(candidate.id);

            const predEnd = new Date(pred.dueDate);
            const curStart = candidate.startDate ? new Date(candidate.startDate) : null;
            const curEnd = candidate.dueDate ? new Date(candidate.dueDate) : null;

            if (!curStart || curStart < predEnd) {
              const durationMs =
                curStart && curEnd && curEnd > curStart
                  ? curEnd.getTime() - curStart.getTime()
                  : 2 * 24 * 60 * 60 * 1000;
              const newStart = predEnd;
              const newEnd = new Date(predEnd.getTime() + durationMs);

              await tx.projectTask.update({
                where: { id: candidate.id },
                data: { startDate: newStart, dueDate: newEnd },
              });
              candidate.startDate = newStart;
              candidate.dueDate = newEnd;
              queue.push(candidate.id);
            }
          }
        }
      }

      return mainUpdated;
    });
    res.json(updated);
    await logAudit(req, {
      action: d.status && d.status !== existing.status ? 'STATUS_CHANGE' : 'UPDATE',
      entityType: 'TASK',
      entityId: updated.id,
      entityLabel: updated.title,
      projectId: updated.projectId,
      summary: `${req.user.nombre} actualizó la tarea "${updated.title}"`,
      changes: diffFields(existing, updated, [
        'status',
        'assigneeId',
        'progressPct',
        'startDate',
        'dueDate',
      ]),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteTask(req, res) {
  try {
    const taskId = parseInt(req.params.taskId, 10);
    if (Number.isNaN(taskId)) return res.status(400).json({ error: 'ID inválido.' });
    const existing = await prisma.projectTask.findUnique({ where: { id: taskId } });
    await prisma.projectTask.delete({ where: { id: taskId } });
    if (existing) {
      await logAudit(req, {
        action: 'DELETE',
        entityType: 'TASK',
        entityId: taskId,
        entityLabel: existing.title,
        projectId: existing.projectId,
        summary: `${req.user.nombre} eliminó la tarea "${existing.title}"`,
      });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── HORAS (TaskTimeLog) ────────────────────────────────
export async function logTaskTime(req, res) {
  try {
    const taskId = parseInt(req.params.taskId, 10);
    if (Number.isNaN(taskId)) return res.status(400).json({ error: 'ID inválido.' });

    const task = await prisma.projectTask.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: 'Tarea no encontrada.' });
    if (!(await assertProjectUnlocked(task.projectId, res))) return;

    if (!canViewRealCosts(req.user.role) && task.assigneeId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para cargar horas en esta tarea.' });
    }

    const parsed = timeLogSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const log = await tx.taskTimeLog.create({
        data: {
          taskId,
          userId: req.user.id,
          hours: round2(parsed.data.hours),
          date: parsed.data.date ?? new Date(),
          notes: parsed.data.notes || null,
        },
        include: { user: { select: { id: true, nombre: true } } },
      });

      const agg = await tx.taskTimeLog.aggregate({
        where: { taskId },
        _sum: { hours: true },
      });

      const updatedTask = await tx.projectTask.update({
        where: { id: taskId },
        data: { loggedHours: round2(agg._sum.hours ?? 0) },
      });

      return { log, loggedHours: updatedTask.loggedHours };
    });

    res.status(201).json(result);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'TIME_LOG',
      entityId: result.log.id,
      entityLabel: task.title,
      projectId: task.projectId,
      summary: `${req.user.nombre} registró ${parsed.data.hours}h en "${task.title}"`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteTaskTimeLog(req, res) {
  try {
    const logId = parseInt(req.params.logId, 10);
    if (Number.isNaN(logId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.taskTimeLog.findUnique({ where: { id: logId } });
    if (!existing) return res.status(404).json({ error: 'Registro de horas no encontrado.' });

    if (!canViewRealCosts(req.user.role) && existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar este registro.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.taskTimeLog.delete({ where: { id: logId } });
      const agg = await tx.taskTimeLog.aggregate({
        where: { taskId: existing.taskId },
        _sum: { hours: true },
      });
      await tx.projectTask.update({
        where: { id: existing.taskId },
        data: { loggedHours: round2(agg._sum.hours ?? 0) },
      });
    });

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── MATERIALES / ACOPIO ────────────────────────────────
export async function createMaterial(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const parsed = createMaterialSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const created = await prisma.projectMaterial.create({
      data: {
        projectId,
        productId: d.productId ?? null,
        codigo: d.codigo || null,
        descripcion: d.descripcion,
        cantidad: d.cantidad,
        unidad: d.unidad || 'u',
        supplierId: d.supplierId ?? null,
        status: d.status,
        expectedAt: d.expectedAt ?? null,
        notes: d.notes || null,
      },
      include: { supplier: { select: { id: true, nombre: true } } },
    });
    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function updateMaterial(req, res) {
  try {
    const materialId = parseInt(req.params.materialId, 10);
    if (Number.isNaN(materialId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectMaterial.findUnique({
      where: { id: materialId },
      include: { project: { include: { tasks: { select: { assigneeId: true } } } } },
    });
    if (!existing) return res.status(404).json({ error: 'Material no encontrado.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;

    const isPrivileged = canViewRealCosts(req.user.role);
    if (!isPrivileged && !canAccessProject(existing.project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para actualizar este material.' });
    }

    const parsed = updateMaterialSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const payload = isPrivileged
      ? {
          ...(d.codigo !== undefined ? { codigo: d.codigo || null } : {}),
          ...(d.descripcion !== undefined ? { descripcion: d.descripcion } : {}),
          ...(d.cantidad !== undefined ? { cantidad: d.cantidad } : {}),
          ...(d.unidad !== undefined ? { unidad: d.unidad || null } : {}),
          ...(d.supplierId !== undefined ? { supplierId: d.supplierId } : {}),
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.expectedAt !== undefined ? { expectedAt: d.expectedAt } : {}),
          ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
        }
      : {
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
        };

    const updated = await prisma.projectMaterial.update({
      where: { id: materialId },
      data: payload,
      include: { supplier: { select: { id: true, nombre: true } } },
    });
    res.json(updated);
    if (d.status && d.status !== existing.status) {
      await logAudit(req, {
        action: 'STATUS_CHANGE',
        entityType: 'MATERIAL',
        entityId: updated.id,
        entityLabel: updated.descripcion,
        projectId: updated.projectId,
        summary: `${req.user.nombre} cambió el material "${updated.descripcion}" a ${updated.status}`,
        changes: { status: { before: existing.status, after: updated.status } },
      });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function deleteMaterial(req, res) {
  try {
    const materialId = parseInt(req.params.materialId, 10);
    if (Number.isNaN(materialId)) return res.status(400).json({ error: 'ID inválido.' });
    await prisma.projectMaterial.delete({ where: { id: materialId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/projects/:id/apply-template ──────────────
export async function applyProjectTemplate(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { phases: true },
    });
    if (!project || project.deletedAt) return res.status(404).json({ error: 'Proyecto no encontrado.' });

    const parsed = applyTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const template = GANTT_TEMPLATES[parsed.data.templateKey];
    const baseDate = parsed.data.startDate ?? project.startDate ?? new Date();
    const baseMs = Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate(), 12, 0, 0);
    const dayMs = 24 * 60 * 60 * 1000;

    await prisma.$transaction(async (tx) => {
      let lastTaskId = null;
      let maxEndDate = null;
      let phaseOrder = (project.phases?.length || 0) + 1;
      let taskOrder = 1;

      for (const phSpec of template.phases) {
        const firstTask = phSpec.tasks[0];
        const lastTask = phSpec.tasks[phSpec.tasks.length - 1];
        const phStart = new Date(baseMs + firstTask.offsetDays * dayMs);
        const phEnd = new Date(baseMs + (lastTask.offsetDays + lastTask.durationDays) * dayMs);

        const createdPhase = await tx.projectPhase.create({
          data: {
            projectId,
            name: phSpec.name,
            order: phaseOrder++,
            isMilestone: phSpec.isMilestone,
            startDate: phStart,
            endDate: phEnd,
          },
        });

        for (const tSpec of phSpec.tasks) {
          const tStart = new Date(baseMs + tSpec.offsetDays * dayMs);
          const tEnd = new Date(baseMs + (tSpec.offsetDays + tSpec.durationDays) * dayMs);
          if (!maxEndDate || tEnd > maxEndDate) maxEndDate = tEnd;

          const createdTask = await tx.projectTask.create({
            data: {
              projectId,
              phaseId: createdPhase.id,
              title: tSpec.title,
              status: 'PENDIENTE',
              priority: 'MEDIA',
              dependsOnTaskId: tSpec.dependsOnPrev ? lastTaskId : null,
              startDate: tStart,
              dueDate: tEnd,
              estimatedHours: tSpec.estimatedHours,
              order: taskOrder++,
            },
          });
          lastTaskId = createdTask.id;
        }
      }

      await tx.project.update({
        where: { id: projectId },
        data: {
          ...(!project.startDate ? { startDate: new Date(baseMs) } : {}),
          ...(!project.targetEndDate && maxEndDate ? { targetEndDate: maxEndDate } : {}),
        },
      });
    });

    await logAudit(req, {
      action: 'TEMPLATE',
      entityType: 'PROJECT',
      entityId: projectId,
      entityLabel: project.code,
      projectId,
      summary: `${req.user.nombre} aplicó la plantilla "${template.label}" en ${project.code}`,
    });

    res.status(201).json({ success: true, template: template.label });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/projects/resource-load ────────────────────
export async function getResourceLoad(req, res) {
  try {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const defaultFrom = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0));
    const defaultTo = new Date(defaultFrom.getTime() + 27 * 24 * 60 * 60 * 1000);

    const from = req.query.from ? new Date(`${req.query.from}T00:00:00Z`) : defaultFrom;
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59Z`) : defaultTo;

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ error: 'Rango de fechas inválido.' });
    }

    const users = await prisma.user.findMany({
      where: { activo: true },
      select: {
        id: true,
        nombre: true,
        role: true,
        assignedTasks: {
          where: {
            project: { deletedAt: null },
            status: { not: 'COMPLETADA' },
            startDate: { not: null, lte: to },
            dueDate: { not: null, gte: from },
          },
          orderBy: { startDate: 'asc' },
          include: {
            project: {
              select: {
                id: true,
                code: true,
                name: true,
                client: { select: { nombre: true } },
              },
            },
          },
        },
      },
      orderBy: [{ role: 'asc' }, { nombre: 'asc' }],
    });

    res.json({
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      users,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

const activationSchema = z.object({
  action: z.enum(['save', 'complete', 'reopen']).default('save'),
  activationDocsVerified: z.boolean().optional(),
  activationCommercialVerified: z.boolean().optional(),
  activationHandoffVerified: z.boolean().optional(),
});

// ── PUT /api/projects/:id/activation ───────────────────
export async function updateProjectActivation(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const project = await assertProjectUnlocked(id, res);
    if (!project) return;

    const full = await prisma.project.findUnique({
      where: { id },
      include: {
        opportunity: { select: { hasPurchaseOrder: true } },
        quote: { select: { status: true } },
        tasks: { select: { id: true } },
      },
    });

    const parsed = activationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    if (d.action === 'reopen') {
      const conf = await requireCriticalConfirmation(req, res);
      if (!conf) return;

      const updated = await prisma.project.update({
        where: { id },
        data: {
          activationCompleted: false,
          activationCompletedAt: null,
          activationCompletedById: null,
        },
      });
      await logAudit(req, {
        action: 'UPDATE',
        entityType: 'PROJECT',
        entityId: id,
        entityLabel: full.code,
        projectId: id,
        summary: `${req.user.nombre} reabrió el checklist de activación de ${full.code} (${conf.justification})`,
      });
      return res.json(updated);
    }

    const docs = d.activationDocsVerified ?? full.activationDocsVerified;
    const commercial = d.activationCommercialVerified ?? full.activationCommercialVerified;
    const handoff = d.activationHandoffVerified ?? full.activationHandoffVerified;

    if (d.action === 'complete') {
      const missing = [];
      if (!docs) missing.push('Documentación y Orden de Compra verificadas');
      if (!commercial) missing.push('Condición comercial confirmada');
      if (!handoff) missing.push('Traspaso a equipo de obra confirmado');
      if (!full.pmId) missing.push('PM asignado');
      if (missing.length > 0) {
        return res.status(400).json({
          error: `Faltan requisitos para completar la activación: ${missing.join(', ')}.`,
        });
      }
    }

    const isCompleting = d.action === 'complete';
    const updated = await prisma.project.update({
      where: { id },
      data: {
        activationDocsVerified: docs,
        activationCommercialVerified: commercial,
        activationHandoffVerified: handoff,
        ...(isCompleting
          ? {
              activationCompleted: true,
              activationCompletedAt: new Date(),
              activationCompletedById: req.user.id,
            }
          : {}),
      },
    });

    if (isCompleting) {
      await logAudit(req, {
        action: 'APPROVE',
        entityType: 'PROJECT',
        entityId: id,
        entityLabel: full.code,
        projectId: id,
        summary: `${req.user.nombre} completó la activación "Listo para Obra" de ${full.code}`,
      });
    }

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PUT /api/projects/:id/lock (Solo ADMIN) ────────────
export async function toggleProjectLock(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.project.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }

    const conf = await requireCriticalConfirmation(req, res);
    if (!conf) return;

    const locked = Boolean(req.body?.locked);
    const updated = await prisma.project.update({
      where: { id },
      data: locked
        ? {
            isLocked: true,
            lockedAt: new Date(),
            lockedById: req.user.id,
            lockReason: conf.justification,
          }
        : {
            isLocked: false,
            lockedAt: null,
            lockedById: null,
            lockReason: null,
          },
    });

    await logAudit(req, {
      action: locked ? 'APPROVE' : 'UPDATE',
      entityType: 'PROJECT',
      entityId: id,
      entityLabel: existing.code,
      projectId: id,
      summary: `${req.user.nombre} ${locked ? 'bloqueó administrativamente' : 'desbloqueó'} el proyecto ${existing.code} (${conf.justification})`,
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
