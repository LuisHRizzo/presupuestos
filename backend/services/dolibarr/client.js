import prisma from '../../lib/prisma.js';

const DEFAULT_DOLIBARR_URL = 'https://crm.iotek.com.ar/api/index.php';

export function sanitizeForLatin1(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .trim();
}

export function splitFullName(fullName) {
  const clean = sanitizeForLatin1(fullName);
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstname: '', lastname: 'Sin nombre' };
  if (parts.length === 1) return { firstname: '', lastname: parts[0] };
  return {
    firstname: parts.slice(0, -1).join(' '),
    lastname: parts[parts.length - 1],
  };
}

export function toUnixSeconds(dateVal) {
  if (!dateVal) return undefined;
  const ms = new Date(dateVal).getTime();
  return Number.isNaN(ms) ? undefined : Math.floor(ms / 1000);
}

export function fromUnixSeconds(sec) {
  const n = Number(sec);
  if (!n || Number.isNaN(n)) return null;
  const d = new Date(n * 1000);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function getDolibarrCredentials(override = {}) {
  const config = await prisma.systemConfig.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  const rawUrl =
    override.dolibarrUrl ||
    config.dolibarrUrl ||
    process.env.DOLIBARR_BASE_URL ||
    DEFAULT_DOLIBARR_URL;

  const apiKey =
    override.dolibarrApiKey || config.dolibarrApiKey || process.env.DOLIBARR_API_KEY || '';

  return {
    url: String(rawUrl).replace(/\/+$/, ''),
    apiKey: String(apiKey).trim(),
  };
}

export async function dolibarrRequest(path, { method = 'GET', body, query, override } = {}) {
  const { url, apiKey } = await getDolibarrCredentials(override);
  if (!url) throw new Error('URL de Dolibarr no configurada.');
  if (!apiKey) throw new Error('Clave API (DOLAPIKEY) de Dolibarr no configurada.');

  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const target = new URL(`${url}${cleanPath}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        target.searchParams.set(k, String(v));
      }
    }
  }

  const res = await fetch(target.toString(), {
    method,
    headers: {
      DOLAPIKEY: apiKey,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });

  const text = await res.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const errMsg =
      (parsed && typeof parsed === 'object' && (parsed.error?.message || parsed.message)) ||
      (typeof parsed === 'string' && parsed) ||
      `HTTP ${res.status}`;
    throw new Error(`Dolibarr API (${res.status}): ${errMsg}`);
  }

  return parsed;
}

export async function dolibarrFetchAllPages(
  endpoint,
  { limit = 200, maxPages = 50, query = {}, requester = dolibarrRequest } = {},
) {
  const all = [];
  for (let page = 0; page < maxPages; page += 1) {
    let chunk = [];
    try {
      const res = await requester(endpoint, { query: { ...query, limit, page } });
      if (Array.isArray(res)) chunk = res;
    } catch (err) {
      if (err.message?.includes('(404)')) break;
      throw err;
    }
    if (chunk.length === 0) break;
    all.push(...chunk);
    if (chunk.length < limit) break;
  }
  return all;
}

export async function testDolibarrConnection(override = {}) {
  const statusData = await dolibarrRequest('/status', { override });
  let userInfo = null;
  try {
    userInfo = await dolibarrRequest('/users/info', { override });
  } catch {
    // Algunos perfiles no tienen /users/info
  }

  return {
    ok: true,
    dolibarrVersion:
      statusData?.success?.dolibarr_version || statusData?.dolibarr_version || 'Desconocida',
    apiVersion: statusData?.success?.api_version || statusData?.api_version || '1',
    userLogin: userInfo?.login || null,
    userName:
      [userInfo?.firstname, userInfo?.lastname].filter(Boolean).join(' ') ||
      userInfo?.login ||
      null,
  };
}
