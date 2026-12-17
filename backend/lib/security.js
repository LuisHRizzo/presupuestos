import bcrypt from 'bcryptjs';
import prisma from './prisma.js';

export async function verifyUserPassword(userId, plainPassword) {
  if (!userId || !plainPassword) return false;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { password: true, activo: true },
  });
  if (!user || !user.activo) return false;
  return bcrypt.compare(String(plainPassword), user.password);
}

export async function requireCriticalConfirmation(req, res, { minJustification = 6 } = {}) {
  const currentPassword = String(req.body?.currentPassword || '');
  const justification = String(req.body?.justification || '').trim();

  if (justification.length < minJustification) {
    res.status(400).json({
      error: `Ingresá una justificación de al menos ${minJustification} caracteres.`,
    });
    return null;
  }

  if (!currentPassword) {
    res.status(400).json({ error: 'Ingresá tu contraseña actual para confirmar esta acción.' });
    return null;
  }

  const ok = await verifyUserPassword(req.user?.id, currentPassword);
  if (!ok) {
    res.status(403).json({ error: 'La contraseña actual es incorrecta.' });
    return null;
  }

  return { justification };
}

export async function assertProjectUnlocked(projectId, res) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, code: true, name: true, isLocked: true, deletedAt: true },
  });

  if (!project || project.deletedAt) {
    res.status(404).json({ error: 'Proyecto no encontrado.' });
    return null;
  }

  if (project.isLocked) {
    res.status(423).json({
      error:
        'El proyecto está bloqueado administrativamente. Un administrador debe desbloquearlo para realizar cambios.',
    });
    return null;
  }

  return project;
}
