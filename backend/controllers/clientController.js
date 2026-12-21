import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { pushClientToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

const createClientSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre del cliente es requerido'),
  cuit: z.string().trim().optional().nullable(),
  direccion: z.string().trim().optional().nullable(),
  telefono: z.string().trim().optional().nullable(),
  email: z.string().trim().email('Email inválido').optional().nullable().or(z.literal('')),
  notas: z.string().trim().optional().nullable(),
});

const updateClientSchema = createClientSchema.partial();

const contactSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre del contacto es requerido'),
  cargo: z.string().trim().max(120).optional().nullable(),
  telefono: z.string().trim().max(80).optional().nullable(),
  email: z.string().trim().email('Email inválido').optional().nullable().or(z.literal('')),
  esPrincipal: z.boolean().optional().default(false),
  notas: z.string().trim().optional().nullable(),
});

const updateContactSchema = contactSchema.partial();

function canAccessClient(client, user) {
  return canViewRealCosts(user.role) || client.ownerId === user.id;
}

// ── GET /api/clients ───────────────────────────────────
export async function listClients(req, res) {
  try {
    const q = String(req.query.q || '').trim();
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 25, 1), 100);

    const where = {
      ...(canViewRealCosts(req.user.role) ? {} : { ownerId: req.user.id }),
      ...(q
        ? {
            OR: [
              { nombre: { contains: q, mode: 'insensitive' } },
              { cuit: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { telefono: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.client.count({ where }),
      prisma.client.findMany({
        where,
        include: {
          owner: { select: { id: true, nombre: true, email: true } },
          contacts: {
            orderBy: [{ esPrincipal: 'desc' }, { nombre: 'asc' }],
          },
          _count: { select: { quotes: true, opportunities: true, contacts: true } },
        },
        orderBy: { updatedAt: 'desc' },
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

// ── GET /api/clients/:id ───────────────────────────────
export async function getClient(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const client = await prisma.client.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, nombre: true, email: true } },
        contacts: {
          orderBy: [{ esPrincipal: 'desc' }, { nombre: 'asc' }],
        },
        opportunities: {
          take: 10,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            title: true,
            stage: true,
            estimatedAmount: true,
            currency: true,
            updatedAt: true,
          },
        },
        quotes: {
          take: 10,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            numero: true,
            version: true,
            status: true,
            modalidad: true,
            currency: true,
            total: true,
            projectName: true,
            createdAt: true,
          },
        },
      },
    });

    if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canAccessClient(client, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para ver este cliente.' });
    }

    res.json(client);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/clients ──────────────────────────────────
export async function createClient(req, res) {
  try {
    const parsed = createClientSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = {
      ...parsed.data,
      email: parsed.data.email || null,
      ownerId: req.user.id,
    };

    const client = await prisma.client.create({
      data,
      include: {
        owner: { select: { id: true, nombre: true, email: true } },
        contacts: true,
        _count: { select: { quotes: true, opportunities: true, contacts: true } },
      },
    });

    res.status(201).json(client);
    runAutoSyncToDolibarr(`client:${client.id}`, () => pushClientToDolibarr(client.id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/clients/:id ─────────────────────────────
export async function updateClient(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.client.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canAccessClient(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar este cliente.' });
    }

    const parsed = updateClientSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = {
      ...parsed.data,
      ...(parsed.data.email !== undefined ? { email: parsed.data.email || null } : {}),
    };

    const updated = await prisma.client.update({
      where: { id },
      data,
      include: {
        owner: { select: { id: true, nombre: true, email: true } },
        contacts: {
          orderBy: [{ esPrincipal: 'desc' }, { nombre: 'asc' }],
        },
        _count: { select: { quotes: true, opportunities: true, contacts: true } },
      },
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/clients/:id ────────────────────────────
export async function deleteClient(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const existing = await prisma.client.findUnique({
      where: { id },
      include: { _count: { select: { quotes: true, opportunities: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canAccessClient(existing, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar este cliente.' });
    }

    if (existing._count.quotes > 0 || existing._count.opportunities > 0) {
      return res.status(409).json({
        error: 'No se puede eliminar un cliente con presupuestos u oportunidades asociadas.',
      });
    }

    await prisma.client.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/clients/:id/contacts ─────────────────────
export async function createContact(req, res) {
  try {
    const clientId = parseInt(req.params.id, 10);
    if (Number.isNaN(clientId)) return res.status(400).json({ error: 'ID de cliente inválido.' });

    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canAccessClient(client, req.user)) {
      return res
        .status(403)
        .json({ error: 'No tenés permisos para agregar contactos a este cliente.' });
    }

    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const contact = await prisma.$transaction(async (tx) => {
      if (data.esPrincipal) {
        await tx.contact.updateMany({
          where: { clientId },
          data: { esPrincipal: false },
        });
      }
      return tx.contact.create({
        data: {
          clientId,
          nombre: data.nombre,
          cargo: data.cargo || null,
          telefono: data.telefono || null,
          email: data.email || null,
          esPrincipal: Boolean(data.esPrincipal),
          notas: data.notas || null,
        },
      });
    });

    res.status(201).json(contact);
    runAutoSyncToDolibarr(`client-contact:${clientId}`, () => pushClientToDolibarr(clientId));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/clients/:id/contacts/:contactId ─────────
export async function updateContact(req, res) {
  try {
    const clientId = parseInt(req.params.id, 10);
    const contactId = parseInt(req.params.contactId, 10);
    if (Number.isNaN(clientId) || Number.isNaN(contactId)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canAccessClient(client, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para editar este contacto.' });
    }

    const existing = await prisma.contact.findFirst({
      where: { id: contactId, clientId },
    });
    if (!existing) return res.status(404).json({ error: 'Contacto no encontrado.' });

    const parsed = updateContactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      if (data.esPrincipal) {
        await tx.contact.updateMany({
          where: { clientId, id: { not: contactId } },
          data: { esPrincipal: false },
        });
      }
      return tx.contact.update({
        where: { id: contactId },
        data: {
          ...(data.nombre !== undefined ? { nombre: data.nombre } : {}),
          ...(data.cargo !== undefined ? { cargo: data.cargo || null } : {}),
          ...(data.telefono !== undefined ? { telefono: data.telefono || null } : {}),
          ...(data.email !== undefined ? { email: data.email || null } : {}),
          ...(data.esPrincipal !== undefined ? { esPrincipal: data.esPrincipal } : {}),
          ...(data.notas !== undefined ? { notas: data.notas || null } : {}),
        },
      });
    });

    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/clients/:id/contacts/:contactId ────────
export async function deleteContact(req, res) {
  try {
    const clientId = parseInt(req.params.id, 10);
    const contactId = parseInt(req.params.contactId, 10);
    if (Number.isNaN(clientId) || Number.isNaN(contactId)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado.' });
    if (!canAccessClient(client, req.user)) {
      return res.status(403).json({ error: 'No tenés permisos para eliminar este contacto.' });
    }

    const existing = await prisma.contact.findFirst({
      where: { id: contactId, clientId },
    });
    if (!existing) return res.status(404).json({ error: 'Contacto no encontrado.' });

    await prisma.contact.delete({ where: { id: contactId } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
