import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import { MATERIAL_STATUSES, canAccessProject, optionalDateSchema } from '../lib/projectHelpers.js';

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
      include: {
        project: {
          include: {
            tasks: { select: { assigneeId: true } },
            commissions: { select: { userId: true } },
          },
        },
      },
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
