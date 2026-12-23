import fs from 'node:fs/promises';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { logAudit } from '../lib/audit.js';
import { assertProjectUnlocked } from '../lib/security.js';
import { canAccessProject, optionalDateSchema } from '../lib/projectHelpers.js';
import {
  deleteAttachmentFile,
  resolveSafeAttachmentPath,
  saveAttachmentBuffer,
} from '../lib/attachmentStorage.js';
import { getDolibarrCredentials } from '../services/dolibarr/client.js';
import { pushDeliveryNoteAttachmentToDolibarr } from '../services/dolibarr/documents.js';
import {
  aggregateDeliveredByMaterial,
  buildDeliveryNoteItemsPayload,
  resolveNextMaterialStatus,
} from '../lib/deliveryNoteHelpers.js';

const createDeliveryNoteSchema = z.object({
  deliveryDate: optionalDateSchema,
  deliveryAddress: z.string().trim().max(300).nullable().optional(),
  recipientName: z.string().trim().max(150).nullable().optional(),
  recipientDni: z.string().trim().max(40).nullable().optional(),
  deliveredBy: z.string().trim().max(150).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  items: z
    .array(
      z.object({
        projectMaterialId: z.coerce.number().int().positive(),
        quantityDelivered: z.coerce.number().int().min(1),
        serialNumbers: z.string().trim().max(300).nullable().optional(),
      }),
    )
    .min(1, 'Seleccioná al menos un material para el remito.'),
});

const cancelDeliveryNoteSchema = z.object({
  reason: z.string().trim().max(300).nullable().optional(),
});

async function generateNextDeliveryNoteNumber(tx) {
  const year = new Date().getFullYear();
  const prefix = `REM-${year}-`;
  const last = await tx.deliveryNote.findFirst({
    where: { numero: { startsWith: prefix } },
    orderBy: { numero: 'desc' },
    select: { numero: true },
  });

  let nextSeq = 1;
  if (last?.numero) {
    const seqPart = parseInt(last.numero.slice(prefix.length), 10);
    if (!Number.isNaN(seqPart)) nextSeq = seqPart + 1;
  }
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

async function loadProjectForAccess(projectId) {
  return prisma.project.findUnique({
    where: { id: projectId },
    include: {
      tasks: { select: { assigneeId: true } },
      commissions: { select: { userId: true } },
      materials: { orderBy: { id: 'asc' } },
    },
  });
}

async function syncMaterialStatuses(tx, projectId, materialIds) {
  if (!materialIds.length) return;
  const [notes, materials] = await Promise.all([
    tx.deliveryNote.findMany({
      where: { projectId, status: { not: 'ANULADO' } },
      include: { items: true },
    }),
    tx.projectMaterial.findMany({
      where: { projectId, id: { in: materialIds } },
    }),
  ]);
  const deliveredMap = aggregateDeliveredByMaterial(notes);

  for (const mat of materials) {
    const delivered = Number(deliveredMap[mat.id] || 0);
    const nextStatus = resolveNextMaterialStatus(mat.status, mat.cantidad, delivered);
    if (nextStatus !== mat.status) {
      await tx.projectMaterial.update({
        where: { id: mat.id },
        data: { status: nextStatus },
      });
    }
  }
}

export async function listProjectDeliveryNotes(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });

    const project = await loadProjectForAccess(projectId);
    if (!project || project.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }
    if (!canViewRealCosts(req.user.role) && !canAccessProject(project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este proyecto.' });
    }

    const items = await prisma.deliveryNote.findMany({
      where: { projectId },
      include: {
        createdBy: { select: { id: true, nombre: true } },
        items: { orderBy: { id: 'asc' } },
      },
      orderBy: [{ deliveryDate: 'desc' }, { id: 'desc' }],
    });

    res.json({
      items,
      deliveredByMaterialId: aggregateDeliveredByMaterial(items),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function getDeliveryNote(req, res) {
  try {
    const noteId = parseInt(req.params.noteId, 10);
    if (Number.isNaN(noteId)) return res.status(400).json({ error: 'ID inválido.' });

    const [note, config] = await Promise.all([
      prisma.deliveryNote.findUnique({
        where: { id: noteId },
        include: {
          createdBy: { select: { id: true, nombre: true, email: true } },
          items: { orderBy: { id: 'asc' } },
          project: {
            include: {
              client: true,
              tasks: { select: { assigneeId: true } },
              commissions: { select: { userId: true } },
            },
          },
        },
      }),
      prisma.systemConfig.findUnique({ where: { id: 1 } }),
    ]);

    if (!note || note.project?.deletedAt) {
      return res.status(404).json({ error: 'Remito no encontrado.' });
    }
    if (!canViewRealCosts(req.user.role) && !canAccessProject(note.project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este remito.' });
    }

    res.json({
      ...note,
      project: {
        id: note.project.id,
        code: note.project.code,
        name: note.project.name,
        client: note.project.client,
      },
      company: {
        companyName: config?.companyName || 'IOTEK SOLUCIONES S.A.',
        companyCuit: config?.companyCuit || '30-71830403-9',
        companyAddress:
          config?.companyAddress || 'Ciudad Autónoma de Buenos Aires, República Argentina',
        companyTagline:
          config?.companyTagline || 'Soluciones en Seguridad, Control de Accesos y Domótica',
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function createDeliveryNote(req, res) {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (Number.isNaN(projectId)) return res.status(400).json({ error: 'ID inválido.' });
    if (!(await assertProjectUnlocked(projectId, res))) return;

    const project = await loadProjectForAccess(projectId);
    if (!project || project.deletedAt) {
      return res.status(404).json({ error: 'Proyecto no encontrado.' });
    }
    if (!canViewRealCosts(req.user.role) && !canAccessProject(project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este proyecto.' });
    }

    const parsed = createDeliveryNoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const d = parsed.data;
    const created = await prisma.$transaction(async (tx) => {
      const existingNotes = await tx.deliveryNote.findMany({
        where: { projectId, status: { not: 'ANULADO' } },
        include: { items: true },
      });
      const deliveredByMaterialId = aggregateDeliveredByMaterial(existingNotes);
      const itemsToCreate = buildDeliveryNoteItemsPayload({
        requestedItems: d.items,
        projectMaterials: project.materials,
        deliveredByMaterialId,
      });

      const numero = await generateNextDeliveryNoteNumber(tx);
      const note = await tx.deliveryNote.create({
        data: {
          numero,
          projectId,
          deliveryDate: d.deliveryDate ?? new Date(),
          deliveryAddress: d.deliveryAddress || null,
          recipientName: d.recipientName || null,
          recipientDni: d.recipientDni || null,
          deliveredBy: d.deliveredBy || req.user.nombre,
          notes: d.notes || null,
          createdById: req.user.id,
          items: { create: itemsToCreate },
        },
        include: {
          createdBy: { select: { id: true, nombre: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });

      await syncMaterialStatuses(
        tx,
        projectId,
        itemsToCreate.map((i) => i.projectMaterialId),
      );
      return note;
    });

    res.status(201).json(created);
    await logAudit(req, {
      action: 'CREATE',
      entityType: 'DELIVERY_NOTE',
      entityId: created.id,
      entityLabel: created.numero,
      projectId,
      summary: `${req.user.nombre} emitió el remito ${created.numero} (${created.items.length} ítems)`,
    });
  } catch (error) {
    if (error.message?.includes('entregar') || error.message?.includes('Material')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: error.message });
  }
}

export async function cancelDeliveryNote(req, res) {
  try {
    const noteId = parseInt(req.params.noteId, 10);
    if (Number.isNaN(noteId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.deliveryNote.findUnique({
      where: { id: noteId },
      include: { items: true },
    });
    if (!existing) return res.status(404).json({ error: 'Remito no encontrado.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;
    if (existing.status === 'ANULADO') {
      return res.status(400).json({ error: 'El remito ya se encuentra anulado.' });
    }

    const parsed = cancelDeliveryNoteSchema.safeParse(req.body || {});
    const reason = parsed.success ? parsed.data.reason || null : null;

    const updated = await prisma.$transaction(async (tx) => {
      const note = await tx.deliveryNote.update({
        where: { id: noteId },
        data: { status: 'ANULADO', cancelledAt: new Date(), cancelReason: reason },
        include: {
          createdBy: { select: { id: true, nombre: true } },
          items: { orderBy: { id: 'asc' } },
        },
      });
      const matIds = existing.items.map((i) => i.projectMaterialId).filter(Boolean);
      await syncMaterialStatuses(tx, existing.projectId, matIds);
      return note;
    });

    res.json(updated);
    await logAudit(req, {
      action: 'STATUS_CHANGE',
      entityType: 'DELIVERY_NOTE',
      entityId: updated.id,
      entityLabel: updated.numero,
      projectId: updated.projectId,
      summary: `${req.user.nombre} anuló el remito ${updated.numero}${reason ? ` (${reason})` : ''}`,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function uploadDeliveryNoteAttachment(req, res) {
  try {
    const noteId = parseInt(req.params.noteId, 10);
    if (Number.isNaN(noteId)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.deliveryNote.findUnique({
      where: { id: noteId },
      include: {
        project: {
          select: {
            id: true,
            dolibarrId: true,
            tasks: { select: { assigneeId: true } },
            commissions: { select: { userId: true } },
          },
        },
      },
    });
    if (!existing) return res.status(404).json({ error: 'Remito no encontrado.' });
    if (!(await assertProjectUnlocked(existing.projectId, res))) return;
    if (!canViewRealCosts(req.user.role) && !canAccessProject(existing.project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este remito.' });
    }
    if (existing.status === 'ANULADO') {
      return res.status(400).json({ error: 'No podés adjuntar comprobante a un remito anulado.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Falta el archivo adjunto.' });

    const saved = await saveAttachmentBuffer('delivery-notes', existing.id, req.file);
    if (existing.signedAttachmentPath) await deleteAttachmentFile(existing.signedAttachmentPath);

    let updated = await prisma.deliveryNote.update({
      where: { id: existing.id },
      data: {
        signedAttachmentPath: saved.attachmentPath,
        signedAttachmentName: saved.attachmentName,
        signedAttachmentMime: saved.attachmentMime,
        signedAt: new Date(),
        dolibarrDocSyncedAt: null,
        status: 'FIRMADO',
      },
      include: {
        createdBy: { select: { id: true, nombre: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });

    let dolibarrDocWarning = null;
    try {
      if (existing.project?.dolibarrId) {
        const creds = await getDolibarrCredentials();
        if (creds?.apiKey) {
          await pushDeliveryNoteAttachmentToDolibarr({
            ...updated,
            project: existing.project,
          });
          updated = await prisma.deliveryNote.findUnique({
            where: { id: existing.id },
            include: {
              createdBy: { select: { id: true, nombre: true } },
              items: { orderBy: { id: 'asc' } },
            },
          });
        }
      }
    } catch (err) {
      dolibarrDocWarning = err.message;
    }

    res.json({ ...updated, ...(dolibarrDocWarning ? { dolibarrDocWarning } : {}) });
    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'DELIVERY_NOTE',
      entityId: updated.id,
      entityLabel: updated.numero,
      projectId: updated.projectId,
      summary: `${req.user.nombre} adjuntó copia firmada "${saved.attachmentName}" al remito ${updated.numero}`,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
}

export async function syncDeliveryNoteToDolibarr(req, res) {
  try {
    const noteId = parseInt(req.params.noteId, 10);
    if (Number.isNaN(noteId)) return res.status(400).json({ error: 'ID inválido.' });

    const note = await prisma.deliveryNote.findUnique({
      where: { id: noteId },
      include: {
        project: {
          select: {
            id: true,
            dolibarrId: true,
            tasks: { select: { assigneeId: true } },
            commissions: { select: { userId: true } },
          },
        },
      },
    });
    if (!note) return res.status(404).json({ error: 'Remito no encontrado.' });
    if (!canViewRealCosts(req.user.role) && !canAccessProject(note.project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este remito.' });
    }
    if (note.status === 'ANULADO') {
      return res.status(400).json({ error: 'No podés sincronizar un remito anulado.' });
    }
    if (!note.signedAttachmentPath) {
      return res
        .status(400)
        .json({ error: 'Subí la copia firmada del remito antes de enviarlo a Dolibarr.' });
    }
    if (!note.project?.dolibarrId) {
      return res
        .status(400)
        .json({ error: 'El proyecto todavía no está sincronizado con Dolibarr.' });
    }

    const result = await pushDeliveryNoteAttachmentToDolibarr(note);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function getDeliveryNoteAttachment(req, res) {
  try {
    const noteId = parseInt(req.params.noteId, 10);
    if (Number.isNaN(noteId)) return res.status(400).json({ error: 'ID inválido.' });

    const note = await prisma.deliveryNote.findUnique({
      where: { id: noteId },
      include: {
        project: {
          include: {
            tasks: { select: { assigneeId: true } },
            commissions: { select: { userId: true } },
          },
        },
      },
    });
    if (!note || !note.signedAttachmentPath) {
      return res.status(404).json({ error: 'El remito no tiene copia firmada adjunta.' });
    }
    if (!canViewRealCosts(req.user.role) && !canAccessProject(note.project, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos sobre este remito.' });
    }

    const absPath = resolveSafeAttachmentPath(note.signedAttachmentPath);
    await fs.access(absPath);
    res.setHeader('Content-Type', note.signedAttachmentMime || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${note.signedAttachmentName || `${note.numero}.pdf`}"`,
    );
    res.sendFile(absPath);
  } catch (error) {
    res.status(404).json({ error: error.message || 'Archivo no encontrado.' });
  }
}
