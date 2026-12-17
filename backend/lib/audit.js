import prisma from './prisma.js';

function normalizeValue(val) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
    return val.slice(0, 10);
  }
  return val;
}

export function diffFields(before, after, fields) {
  if (!before || !after) return null;
  const changes = {};
  let hasChanges = false;

  for (const field of fields) {
    const prev = normalizeValue(before[field]);
    const next = normalizeValue(after[field]);
    if (prev !== next) {
      changes[field] = { before: prev, after: next };
      hasChanges = true;
    }
  }

  return hasChanges ? changes : null;
}

export async function logAudit(
  req,
  {
    action,
    entityType,
    entityId = null,
    entityLabel = null,
    projectId = null,
    opportunityId = null,
    summary,
    changes = null,
    userOverride = null,
  },
) {
  try {
    const actor = userOverride || req?.user;
    const rawIp = req?.headers?.['x-forwarded-for'] || req?.ip || null;
    const ipAddress = Array.isArray(rawIp)
      ? rawIp[0]
      : rawIp
        ? String(rawIp).split(',')[0].trim()
        : null;

    let safeChanges = null;
    if (changes && typeof changes === 'object' && Object.keys(changes).length > 0) {
      safeChanges = JSON.parse(JSON.stringify(changes));
    }

    await prisma.auditLog.create({
      data: {
        userId: actor?.id ?? null,
        userName: actor?.nombre || 'Sistema',
        userRole: actor?.role || 'SYSTEM',
        action,
        entityType,
        entityId: entityId ?? null,
        entityLabel: entityLabel ?? null,
        projectId: projectId ?? null,
        opportunityId: opportunityId ?? null,
        summary,
        changes: safeChanges ?? undefined,
        ipAddress,
      },
    });
  } catch (err) {
    // La auditoría nunca debe interrumpir la operación principal
    console.error('Error registrando auditoría:', err?.message || err);
  }
}
