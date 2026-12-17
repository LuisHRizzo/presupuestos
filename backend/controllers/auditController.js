import prisma from '../lib/prisma.js';
import { logAudit } from '../lib/audit.js';
import { requireCriticalConfirmation } from '../lib/security.js';

function buildAuditWhere(query) {
  const q = String(query.q || '').trim();
  const userId = query.userId ? parseInt(query.userId, 10) : null;
  const entityType = String(query.entityType || '').trim();
  const action = String(query.action || '').trim();
  const projectId = query.projectId ? parseInt(query.projectId, 10) : null;
  const opportunityId = query.opportunityId ? parseInt(query.opportunityId, 10) : null;
  const from = query.from ? new Date(`${query.from}T00:00:00.000Z`) : null;
  const to = query.to ? new Date(`${query.to}T23:59:59.999Z`) : null;

  return {
    ...(userId && !Number.isNaN(userId) ? { userId } : {}),
    ...(entityType ? { entityType } : {}),
    ...(action ? { action } : {}),
    ...(projectId && !Number.isNaN(projectId) ? { projectId } : {}),
    ...(opportunityId && !Number.isNaN(opportunityId) ? { opportunityId } : {}),
    ...(from && !Number.isNaN(from.getTime())
      ? {
          createdAt: {
            gte: from,
            ...(to && !Number.isNaN(to.getTime()) ? { lte: to } : {}),
          },
        }
      : to && !Number.isNaN(to.getTime())
        ? { createdAt: { lte: to } }
        : {}),
    ...(q
      ? {
          OR: [
            { summary: { contains: q, mode: 'insensitive' } },
            { entityLabel: { contains: q, mode: 'insensitive' } },
            { userName: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

// ── GET /api/audit (Solo lectura ADMIN/PM) ─────────────
export async function listAuditLogs(req, res) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 40, 1), 200);
    const where = buildAuditWhere(req.query);

    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(Math.ceil(total / pageSize), 1),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// ── GET /api/audit/export (CSV solo lectura ADMIN/PM) ──
export async function exportAuditCsv(req, res) {
  try {
    const where = buildAuditWhere(req.query);
    const rows = await prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 2000,
    });

    const header = [
      'Fecha',
      'Usuario',
      'Rol',
      'Accion',
      'Entidad',
      'Etiqueta',
      'ProyectoID',
      'OportunidadID',
      'Resumen',
      'Cambios',
      'IP',
    ].join(',');

    const lines = rows.map((r) =>
      [
        r.createdAt.toISOString(),
        r.userName,
        r.userRole,
        r.action,
        r.entityType,
        r.entityLabel || '',
        r.projectId ?? '',
        r.opportunityId ?? '',
        r.summary,
        r.changes ? JSON.stringify(r.changes) : '',
        r.ipAddress || '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const csv = `\uFEFF${[header, ...lines].join('\r\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="auditoria-iotek.csv"');
    res.send(csv);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── GET /api/governance/trash (Solo ADMIN) ─────────────
export async function listTrash(req, res) {
  try {
    const [projects, invoices] = await Promise.all([
      prisma.project.findMany({
        where: { deletedAt: { not: null } },
        orderBy: { deletedAt: 'desc' },
        select: {
          id: true,
          code: true,
          name: true,
          deletedAt: true,
          deletionReason: true,
          client: { select: { nombre: true } },
        },
      }),
      prisma.projectInvoice.findMany({
        where: { deletedAt: { not: null } },
        orderBy: { deletedAt: 'desc' },
        select: {
          id: true,
          number: true,
          direction: true,
          currency: true,
          totalAmount: true,
          deletedAt: true,
          deletionReason: true,
          project: { select: { id: true, code: true, name: true } },
        },
      }),
    ]);

    res.json({ projects, invoices });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/governance/projects/:id/restore ──────────
export async function restoreProject(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.project.findUnique({ where: { id } });
    if (!existing || !existing.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado en papelera.' });
    }

    const conf = await requireCriticalConfirmation(req, res);
    if (!conf) return;

    const restored = await prisma.project.update({
      where: { id },
      data: { deletedAt: null, deletedById: null, deletionReason: null },
    });

    await logAudit(req, {
      action: 'RESTORE',
      entityType: 'PROJECT',
      entityId: id,
      entityLabel: restored.code,
      projectId: id,
      summary: `${req.user.nombre} restauró el proyecto ${restored.code} desde papelera (${conf.justification})`,
    });

    res.json(restored);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/governance/invoices/:id/restore ──────────
export async function restoreInvoice(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.projectInvoice.findUnique({ where: { id } });
    if (!existing || !existing.deletedAt) {
      return res.status(404).json({ error: 'Factura no encontrada en papelera.' });
    }

    const conf = await requireCriticalConfirmation(req, res);
    if (!conf) return;

    const restored = await prisma.projectInvoice.update({
      where: { id },
      data: { deletedAt: null, deletedById: null, deletionReason: null },
    });

    await logAudit(req, {
      action: 'RESTORE',
      entityType: 'INVOICE',
      entityId: id,
      entityLabel: restored.number,
      projectId: restored.projectId,
      summary: `${req.user.nombre} restauró la factura ${restored.number} desde papelera (${conf.justification})`,
    });

    res.json(restored);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
