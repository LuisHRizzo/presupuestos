import bcrypt from 'bcryptjs';
import prisma from '../../lib/prisma.js';
import { dolibarrRequest, getDolibarrCredentials, sanitizeForLatin1 } from './client.js';

function splitUserName(fullName) {
  const clean = sanitizeForLatin1(String(fullName || '').trim()) || 'Usuario Iotek';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) {
    return { firstname: parts[0], lastname: parts[0] };
  }
  return {
    firstname: parts[0],
    lastname: parts.slice(1).join(' '),
  };
}

function buildDolibarrLogin(user) {
  const base = String(user.email || `user${user.id}`)
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  return base || `user${user.id}`;
}

/**
 * Triggers a best-effort Dolibarr sync in the background without blocking HTTP responses.
 * @param {string} label
 * @param {() => Promise<unknown>} taskFn
 */
export function runAutoSyncToDolibarr(label, taskFn) {
  (async () => {
    try {
      const creds = await getDolibarrCredentials();
      if (!creds) return;
      await taskFn();
    } catch (err) {
      console.error(`[Dolibarr AutoSync] ${label} error:`, err.message);
    }
  })();
}

/**
 * Creates or updates a local User in Dolibarr /users and records dolibarrId.
 * @param {number} userId
 * @param {string} [plainPassword]
 */
export async function pushUserToDolibarr(userId, plainPassword) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error('Usuario no encontrado');

  const { firstname, lastname } = splitUserName(user.nombre);
  const login = buildDolibarrLogin(user);
  const email = sanitizeForLatin1(user.email);
  const basePayload = {
    firstname,
    lastname,
    email,
    statut: user.activo ? 1 : 0,
    ...(plainPassword ? { pass: plainPassword } : {}),
  };

  let dolibarrId = user.dolibarrId;

  if (!dolibarrId) {
    const existingList = await dolibarrRequest('/users?limit=100').catch(() => []);
    if (Array.isArray(existingList)) {
      const match = existingList.find(
        (u) =>
          (u.email && u.email.toLowerCase() === email.toLowerCase()) ||
          (u.login && u.login.toLowerCase() === login.toLowerCase()),
      );
      if (match?.id) {
        dolibarrId = Number(match.id);
      }
    }
  }

  if (dolibarrId) {
    await dolibarrRequest(`/users/${dolibarrId}`, {
      method: 'PUT',
      body: basePayload,
    });
  } else {
    const createdId = await dolibarrRequest('/users', {
      method: 'POST',
      body: {
        ...basePayload,
        login,
        pass: plainPassword || `Iotek#${user.id}2026`,
        employee: 1,
      },
    });
    dolibarrId = Number(createdId?.id ?? createdId);
  }

  if (!dolibarrId || Number.isNaN(dolibarrId)) {
    throw new Error('Dolibarr no devolvió un ID válido para el usuario');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      dolibarrId,
      dolibarrSyncedAt: new Date(),
    },
  });

  return { dolibarrId, email: user.email };
}

const IGNORED_DOLIBARR_LOGINS = new Set(['administrator', 'integracion.nexus']);

/**
 * Pulls active users from Dolibarr /users into local User records.
 */
export async function pullUsersFromDolibarr() {
  const remoteUsers = await dolibarrRequest('/users?limit=200');
  if (!Array.isArray(remoteUsers)) {
    return { fetched: 0, created: 0, updated: 0, skipped: 0 };
  }

  let created = 0;
  let updated = 0;
  let skipped = 0;
  const defaultHash = await bcrypt.hash('Iotek2026!', 10);

  for (const u of remoteUsers) {
    const login = String(u.login || '').trim();
    if (String(u.statut) !== '1' || IGNORED_DOLIBARR_LOGINS.has(login.toLowerCase())) {
      skipped += 1;
      continue;
    }

    const dolibarrId = Number(u.id);
    if (!dolibarrId || Number.isNaN(dolibarrId)) {
      skipped += 1;
      continue;
    }

    const nombre =
      sanitizeForLatin1([u.firstname, u.lastname].filter(Boolean).join(' ').trim()) ||
      login ||
      `Usuario ${dolibarrId}`;
    const rawEmail = sanitizeForLatin1(u.email || '');
    const email = rawEmail.includes('@')
      ? rawEmail.toLowerCase()
      : `${(login || `user${dolibarrId}`).toLowerCase()}@iotek.local`;

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { dolibarrId },
          { email: { equals: email, mode: 'insensitive' } },
          { nombre: { equals: nombre, mode: 'insensitive' } },
        ],
      },
    });

    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { dolibarrId, dolibarrSyncedAt: new Date() },
      });
      updated += 1;
    } else {
      await prisma.user.create({
        data: {
          nombre,
          email,
          password: defaultHash,
          role: 'INSTALADOR',
          activo: true,
          dolibarrId,
          dolibarrSyncedAt: new Date(),
        },
      });
      created += 1;
    }
  }

  return { fetched: remoteUsers.length, created, updated, skipped };
}

/**
 * Pushes all active local users to Dolibarr /users.
 */
export async function pushAllUsersToDolibarr() {
  const users = await prisma.user.findMany({
    where: { activo: true },
    orderBy: { id: 'asc' },
  });

  let pushed = 0;
  const errors = [];
  for (const u of users) {
    try {
      await pushUserToDolibarr(u.id);
      pushed += 1;
    } catch (err) {
      errors.push({ email: u.email, error: err.message });
    }
  }

  return { total: users.length, pushed, errors };
}
