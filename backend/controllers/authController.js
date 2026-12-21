import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { getJwtSecret } from '../middleware/auth.js';
import { logAudit } from '../lib/audit.js';

const JWT_EXPIRES = '24h';

const loginSchema = z.object({
  email: z.string().trim().email('Email inválido'),
  password: z.string().min(1, 'Contraseña requerida'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Contraseña actual requerida'),
  newPassword: z.string().min(6, 'La nueva contraseña debe tener al menos 6 caracteres'),
});

// ── POST /api/auth/login ───────────────────────────────
export async function login(req, res) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

    if (!user || !user.activo) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    const token = jwt.sign(
      { id: user.id, nombre: user.nombre, email: user.email, role: user.role },
      getJwtSecret(),
      { algorithm: 'HS256', expiresIn: JWT_EXPIRES },
    );

    await logAudit(req, {
      action: 'LOGIN',
      entityType: 'USER',
      entityId: user.id,
      entityLabel: user.email,
      summary: `${user.nombre} (${user.role}) inició sesión`,
      userOverride: user,
    });

    res.json({
      token,
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        role: user.role,
        defaultMarkupPct: user.defaultMarkupPct,
        commissionPct: user.commissionPct,
        commissionOnAllProjects: user.commissionOnAllProjects,
      },
    });
  } catch (error) {
    console.error('Error en login:', error.message);
    res.status(500).json({ error: 'Error interno.' });
  }
}

// ── GET /api/auth/me ───────────────────────────────────
export async function me(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        nombre: true,
        email: true,
        role: true,
        defaultMarkupPct: true,
        commissionPct: true,
        commissionOnAllProjects: true,
        activo: true,
      },
    });

    if (!user || !user.activo) {
      return res.status(401).json({ error: 'Usuario inactivo o inexistente.' });
    }

    res.json({ user });
  } catch (error) {
    console.error('Error en me:', error.message);
    res.status(500).json({ error: 'Error interno.' });
  }
}

// ── POST /api/auth/change-password ─────────────────────
export async function changePassword(req, res) {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Datos inválidos.' });
    }

    const { currentPassword, newPassword } = parsed.data;
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user || !user.activo) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const ok = await bcrypt.compare(currentPassword, user.password);
    if (!ok) {
      return res.status(400).json({ error: 'La contraseña actual es incorrecta.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hash },
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Error en changePassword:', error.message);
    res.status(500).json({ error: 'Error interno.' });
  }
}
