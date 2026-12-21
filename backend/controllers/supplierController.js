import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { canViewRealCosts } from '../lib/pricing.js';
import { pushSupplierToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

const createSupplierSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre del proveedor es requerido').max(100),
  contacto: z.string().trim().max(120).optional().nullable(),
  telefono: z.string().trim().max(60).optional().nullable(),
  email: z.string().trim().email('Email inválido').optional().nullable().or(z.literal('')),
  notas: z.string().trim().max(500).optional().nullable(),
});

const updateSupplierSchema = createSupplierSchema.partial().extend({
  activo: z.boolean().optional(),
});

// ── GET /api/suppliers ─────────────────────────────────
export async function listSuppliers(req, res) {
  try {
    const includeInactive = req.query.includeInactive === 'true' && canViewRealCosts(req.user.role);
    const suppliers = await prisma.supplier.findMany({
      where: includeInactive ? {} : { activo: true },
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    });
    res.json(suppliers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/suppliers ────────────────────────────────
export async function createSupplier(req, res) {
  try {
    const parsed = createSupplierSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const nombre = parsed.data.nombre.trim();
    const existing = await prisma.supplier.findFirst({
      where: { nombre: { equals: nombre, mode: 'insensitive' } },
    });

    if (existing) {
      if (!existing.activo) {
        const reactivated = await prisma.supplier.update({
          where: { id: existing.id },
          data: {
            activo: true,
            contacto: parsed.data.contacto ?? existing.contacto,
            telefono: parsed.data.telefono ?? existing.telefono,
            email: parsed.data.email || existing.email,
            notas: parsed.data.notas ?? existing.notas,
          },
        });
        res.status(201).json(reactivated);
        runAutoSyncToDolibarr(`supplier:${reactivated.id}`, () =>
          pushSupplierToDolibarr(reactivated.id),
        );
        return;
      }
      return res.status(409).json({ error: `El proveedor "${existing.nombre}" ya existe.` });
    }

    const supplier = await prisma.supplier.create({
      data: {
        nombre,
        contacto: parsed.data.contacto || null,
        telefono: parsed.data.telefono || null,
        email: parsed.data.email || null,
        notas: parsed.data.notas || null,
      },
    });
    res.status(201).json(supplier);
    runAutoSyncToDolibarr(`supplier:${supplier.id}`, () => pushSupplierToDolibarr(supplier.id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/suppliers/:id ───────────────────────────
export async function updateSupplier(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    const parsed = updateSupplierSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const data = {
      ...parsed.data,
      ...(parsed.data.email !== undefined ? { email: parsed.data.email || null } : {}),
    };

    const updated = await prisma.supplier.update({
      where: { id },
      data,
    });
    res.json(updated);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Proveedor no encontrado.' });
    if (error.code === 'P2002')
      return res.status(409).json({ error: 'Ya existe un proveedor con ese nombre.' });
    res.status(500).json({ error: error.message });
  }
}

// ── DELETE /api/suppliers/:id ──────────────────────────
export async function deleteSupplier(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID inválido.' });

    await prisma.supplier.update({
      where: { id },
      data: { activo: false },
    });
    res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Proveedor no encontrado.' });
    res.status(500).json({ error: error.message });
  }
}
