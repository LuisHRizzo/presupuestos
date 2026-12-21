import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { diffFields, logAudit } from '../lib/audit.js';
import { pushUserToDolibarr, runAutoSyncToDolibarr } from '../services/dolibarrService.js';

const ROLES = ['ADMIN', 'PM', 'INSTALADOR'];

const createUserSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre es requerido'),
  email: z
    .string()
    .trim()
    .email('Email inválido')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  role: z.enum(ROLES).default('INSTALADOR'),
  defaultMarkupPct: z.coerce.number().min(0).max(300).default(0),
  commissionPct: z.coerce.number().min(0).max(100).default(0),
  commissionOnAllProjects: z.boolean().default(false),
});

const updateUserSchema = z.object({
  nombre: z.string().trim().min(2).optional(),
  role: z.enum(ROLES).optional(),
  activo: z.boolean().optional(),
  defaultMarkupPct: z.coerce.number().min(0).max(300).optional(),
  commissionPct: z.coerce.number().min(0).max(100).optional(),
  commissionOnAllProjects: z.boolean().optional(),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').optional(),
});

const userSelect = {
  id: true,
  nombre: true,
  email: true,
  role: true,
  defaultMarkupPct: true,
  commissionPct: true,
  commissionOnAllProjects: true,
  activo: true,
  createdAt: true,
  updatedAt: true,
};

// ── GET /api/users ─────────────────────────────────────
export async function listUsers(req, res) {
  try {
    const users = await prisma.user.findMany({
      select: userSelect,
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── POST /api/users ────────────────────────────────────
export async function createUser(req, res) {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const {
      nombre,
      email,
      password,
      role,
      defaultMarkupPct,
      commissionPct,
      commissionOnAllProjects,
    } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese email.' });
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        nombre,
        email,
        password: hash,
        role,
        defaultMarkupPct,
        commissionPct,
        commissionOnAllProjects,
      },
      select: userSelect,
    });

    await logAudit(req, {
      action: 'CREATE',
      entityType: 'USER',
      entityId: user.id,
      entityLabel: user.email,
      summary: `${req.user.nombre} creó el usuario ${user.nombre} (${user.role})`,
    });

    res.status(201).json(user);
    runAutoSyncToDolibarr(`user:${user.id}`, () => pushUserToDolibarr(user.id, password));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

// ── PATCH /api/users/:id ───────────────────────────────
export async function updateUser(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'ID de usuario inválido.' });
    }

    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const data = { ...parsed.data };

    // Evitar dejar el sistema sin ningún ADMIN activo
    const removesAdmin =
      target.role === 'ADMIN' &&
      target.activo &&
      (data.activo === false || (data.role && data.role !== 'ADMIN'));

    if (removesAdmin) {
      const activeAdmins = await prisma.user.count({
        where: { role: 'ADMIN', activo: true },
      });
      if (activeAdmins <= 1) {
        return res.status(400).json({
          error: 'No se puede desactivar o degradar al único administrador activo.',
        });
      }
    }

    const plainPassword = data.password;
    if (data.password) {
      data.password = await bcrypt.hash(data.password, 10);
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: userSelect,
    });

    await logAudit(req, {
      action: 'UPDATE',
      entityType: 'USER',
      entityId: updated.id,
      entityLabel: updated.email,
      summary: `${req.user.nombre} actualizó al usuario ${updated.nombre}`,
      changes: diffFields(target, updated, [
        'nombre',
        'role',
        'activo',
        'defaultMarkupPct',
        'commissionPct',
        'commissionOnAllProjects',
      ]),
    });

    res.json(updated);
    runAutoSyncToDolibarr(`user:${updated.id}`, () =>
      pushUserToDolibarr(updated.id, plainPassword),
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
