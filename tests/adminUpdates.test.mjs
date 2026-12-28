import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAdminUpdatesHandlers } from '../backend/controllers/adminUpdatesController.js';
import {
  createRequireActiveAdmin,
  enforceSameOrigin,
} from '../backend/middleware/requireActiveAdmin.js';
import { createUpdateRateLimiters } from '../backend/routes/adminUpdateRoutes.js';
import { UpdaterError } from '../backend/services/updaterClient.js';
import {
  StoreCorruptionError,
  createUpdaterStore,
  readJsonStrict,
  validateReleaseEnvContent,
} from '../ops/updater/lib/updaterStore.mjs';

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

const VALID_BE = 'gitregistry.01lab.org:9001/iotek/presupuestos/backend@sha256:' + 'a'.repeat(64);
const VALID_FE = 'gitregistry.01lab.org:9001/iotek/presupuestos/frontend@sha256:' + 'b'.repeat(64);

const tempDirs = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('requireActiveAdmin and strict Origin validation', () => {
  it('rejects missing user, inactive admin, and non-admin roles without exposing password', async () => {
    const mw = createRequireActiveAdmin({
      user: {
        findUnique: async ({ where }) => {
          if (where.id === 1) return { id: 1, role: 'ADMIN', activo: false };
          if (where.id === 2) return { id: 2, role: 'PM', activo: true };
          return { id: 3, role: 'ADMIN', activo: true, nombre: 'Admin', email: 'a@iotek.com.ar' };
        },
      },
    });

    const resNoUser = makeRes();
    await mw({ user: null }, resNoUser, () => {});
    expect(resNoUser.statusCode).toBe(401);

    const resInactive = makeRes();
    await mw({ user: { id: 1 } }, resInactive, () => {});
    expect(resInactive.statusCode).toBe(401);

    const resPm = makeRes();
    await mw({ user: { id: 2 } }, resPm, () => {});
    expect(resPm.statusCode).toBe(403);

    const next = vi.fn();
    const reqOk = { user: { id: 3 } };
    const resOk = makeRes();
    await mw(reqOk, resOk, next);
    expect(next).toHaveBeenCalledOnce();
    expect(reqOk.adminUser).not.toHaveProperty('password');
  });

  it('validates Origin strictly against configured allowlist (ignoring Host/X-Forwarded-Host)', () => {
    for (const headers of [
      { host: 'presupuestos.iotek.dydns.io' },
      { host: 'presupuestos.iotek.dydns.io', origin: 'not-a-url' },
      { host: 'evil.example', origin: 'https://evil.example' },
    ]) {
      const res = makeRes();
      const next = vi.fn();
      enforceSameOrigin({ headers }, res, next);
      expect(res.statusCode).toBe(403);
      expect(next).not.toHaveBeenCalled();
    }

    const resOk = makeRes();
    const nextOk = vi.fn();
    enforceSameOrigin(
      { headers: { origin: 'https://presupuestos.iotek.dydns.io' } },
      resOk,
      nextOk,
    );
    expect(nextOk).toHaveBeenCalledOnce();
  });
});

describe('per-admin rate limiter', () => {
  it('enforces independent limits per admin ID and returns 429 without ERL warnings', async () => {
    const { writeLimiter } = createUpdateRateLimiters({ writeMax: 2 });
    const server = http.createServer((req, res) => {
      req.adminUser = { id: Number(req.headers['x-admin-id'] || 1) };
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.send = (body) => res.end(typeof body === 'string' ? body : JSON.stringify(body));
      writeLimiter(req, res, () => {
        res.statusCode = 200;
        res.end('ok');
      });
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const port = server.address().port;
      const callAs = (adminId) =>
        fetch(`http://127.0.0.1:${port}/test-limit`, {
          method: 'POST',
          headers: { 'x-admin-id': String(adminId) },
        });

      expect((await callAs(10)).status).toBe(200);
      expect((await callAs(10)).status).toBe(200);
      expect((await callAs(10)).status).toBe(429);
      // Independent bucket for second admin
      expect((await callAs(11)).status).toBe(200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('adminUpdatesController handlers', () => {
  const adminUser = { id: 1, nombre: 'Admin IOTEK', email: 'admin@iotek.com.ar' };

  it('returns 503 when web updater is disabled and 400 on invalid jobId', async () => {
    const disabled = createAdminUpdatesHandlers({ isEnabledFn: () => false });
    const res503 = makeRes();
    await disabled.getUpdateStatus({ adminUser }, res503);
    expect(res503.statusCode).toBe(503);

    const enabled = createAdminUpdatesHandlers({ isEnabledFn: () => true });
    const res400 = makeRes();
    await enabled.getUpdateJob({ params: { jobId: '../etc/passwd' } }, res400);
    expect(res400.statusCode).toBe(400);
  });

  it('audits rejections, check/apply, and never leaks secrets', async () => {
    const auditLogger = vi.fn(async () => {});
    const validJobId = 'f'.repeat(32);
    const validCandId = 'a'.repeat(32);
    const startApplySpy = vi.fn(async () => ({
      jobId: validJobId,
      status: 'QUEUED',
      previousVersion: 'actual (111)',
      targetVersion: 'develop@abc1234',
    }));

    const handlers = createAdminUpdatesHandlers({
      isEnabledFn: () => true,
      getAdminPasswordHash: async () => 'hashed-pass',
      bcryptCompare: async (plain) => plain === 'super-secret-password',
      auditLogger,
      client: {
        startCheck: async () => ({ jobId: validJobId, status: 'QUEUED' }),
        startApply: startApplySpy,
        getStatus: async () => ({
          environment: 'DEV',
          stateCode: 'UP_TO_DATE',
          lastJob: {
            jobId: validJobId,
            auditId: 'audit-1',
            action: 'apply',
            status: 'SUCCEEDED',
            message: 'OK',
          },
        }),
      },
    });

    const resBadPass = makeRes();
    await handlers.startUpdateApply(
      {
        adminUser,
        headers: { 'idempotency-key': 'idem-key-1234' },
        body: { candidateId: validCandId, password: 'wrong' },
      },
      resBadPass,
    );
    expect(resBadPass.statusCode).toBe(403);
    expect(auditLogger).toHaveBeenCalledTimes(1);

    const resApply = makeRes();
    await handlers.startUpdateApply(
      {
        adminUser,
        headers: { 'idempotency-key': 'idem-key-5678' },
        body: { candidateId: validCandId, password: 'super-secret-password' },
      },
      resApply,
    );
    expect(resApply.statusCode).toBe(202);
    expect(JSON.stringify(startApplySpy.mock.calls)).not.toContain('super-secret-password');
    expect(JSON.stringify(auditLogger.mock.calls[1][1])).not.toContain('super-secret-password');
    expect(JSON.stringify(resApply.body)).not.toContain('super-secret-password');
  });

  it('maps socket errors to 503 AGENT_UNAVAILABLE', async () => {
    const handlers = createAdminUpdatesHandlers({
      isEnabledFn: () => true,
      client: {
        getStatus: async () => {
          throw new UpdaterError('Agente no disponible', 503, 'AGENT_UNAVAILABLE');
        },
      },
    });
    const res = makeRes();
    await handlers.getUpdateStatus({ adminUser }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe('AGENT_UNAVAILABLE');
  });
});

describe('updaterStore single-writer separation & validations', () => {
  it('validates release.env strictly and throws StoreCorruptionError on corrupt JSON', () => {
    expect(
      validateReleaseEnvContent(`BACKEND_IMAGE=${VALID_BE}\nFRONTEND_IMAGE=${VALID_FE}\n`).ok,
    ).toBe(true);
    expect(
      validateReleaseEnvContent(`BACKEND_IMAGE=${VALID_BE}\nBACKEND_IMAGE=${VALID_BE}\n`).ok,
    ).toBe(false);
    expect(
      validateReleaseEnvContent(
        `BACKEND_IMAGE=docker.io/evil/backend@sha256:${'a'.repeat(64)}\nFRONTEND_IMAGE=${VALID_FE}\n`,
      ).ok,
    ).toBe(false);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-corrupt-'));
    tempDirs.push(dir);
    const corruptFile = path.join(dir, 'bad.json');
    fs.writeFileSync(corruptFile, '{truncated');
    expect(() => readJsonStrict(corruptFile)).toThrow(StoreCorruptionError);
  });

  it('enforces idempotency conflicts, candidate binding, concurrency, and stale NEEDS_REVIEW', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-store-'));
    tempDirs.push(dir);
    let nowMs = 1_700_000_000_000;
    const store = createUpdaterStore({
      stateDir: dir,
      candidateTtlMs: 60_000,
      nowFn: () => nowMs,
    });

    const cand = store.registerExecCandidate({
      backendImage: VALID_BE,
      frontendImage: VALID_FE,
      commitShort: '6f72af8',
      pipelineId: 50,
      requestedById: 1,
    });
    const st = store.loadPublicStatus();
    st.stateCode = 'UPDATE_AVAILABLE';
    st.availableCandidate = {
      candidateId: cand.candidateId,
      label: cand.label,
      expiresAt: cand.expiresAt,
      requestedById: 1,
      hasChanges: true,
    };
    store.savePublicStatus(st);

    // Wrong admin rejected (409)
    const wrongUser = store.createApplyJob({
      candidateId: cand.candidateId,
      idempotencyKey: 'key-wrong-user-1',
      requestedBy: { id: 99, email: 'other@iotek.com.ar' },
      auditId: 'aud-1',
    });
    expect(wrongUser.status).toBe(409);

    // Valid apply creates inbox request & accepted job
    const apply1 = store.createApplyJob({
      candidateId: cand.candidateId,
      idempotencyKey: 'key-valid-user-1',
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-2',
    });
    expect(apply1.status).toBe(202);
    expect(apply1.deduplicated).toBe(false);

    // Same idempotency key with same params deduplicates
    const applyDup = store.createApplyJob({
      candidateId: cand.candidateId,
      idempotencyKey: 'key-valid-user-1',
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-3',
    });
    expect(applyDup.status).toBe(202);
    expect(applyDup.deduplicated).toBe(true);
    expect(applyDup.job.jobId).toBe(apply1.job.jobId);

    // Same idempotency key with different candidate returns 409 conflict
    const applyConflict = store.createApplyJob({
      candidateId: 'c'.repeat(32),
      idempotencyKey: 'key-valid-user-1',
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-4',
    });
    expect(applyConflict.status).toBe(409);
    expect(applyConflict.code).toBe('IDEMPOTENCY_CONFLICT');

    // Concurrent check rejected while apply is in inbox
    const concurrentCheck = store.createCheckJob({
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-5',
    });
    expect(concurrentCheck.status).toBe(409);

    // Stale queued job becomes NEEDS_REVIEW after timeout
    nowMs += 120_000;
    const restarted = createUpdaterStore({ stateDir: dir, nowFn: () => nowMs });
    expect(restarted.getJob(apply1.job.jobId)?.status).toBe('NEEDS_REVIEW');
  });
});
