import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAdminUpdatesHandlers } from '../backend/controllers/adminUpdatesController.js';
import {
  createRequireActiveAdmin,
  enforceSameOrigin,
} from '../backend/middleware/requireActiveAdmin.js';
import { UpdaterError } from '../backend/services/updaterClient.js';
import { createUpdaterStore, validateReleaseEnvContent } from '../ops/updater/lib/updaterStore.mjs';

function makeRes() {
  const res = {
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
  return res;
}

const VALID_BE = 'gitregistry.01lab.org:9001/iotek/presupuestos/backend@sha256:' + 'a'.repeat(64);
const VALID_FE = 'gitregistry.01lab.org:9001/iotek/presupuestos/frontend@sha256:' + 'b'.repeat(64);

const tempDirs = [];
afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('requireActiveAdmin and enforceSameOrigin', () => {
  it('rejects missing user, inactive admin, and non-admin roles', async () => {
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
    const resOk = makeRes();
    await mw({ user: { id: 3 } }, resOk, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('rejects cross-origin mutating requests and allows same-origin', () => {
    const resBad = makeRes();
    const nextBad = vi.fn();
    enforceSameOrigin(
      { headers: { host: 'presupuestos.iotek.dydns.io', origin: 'https://evil.example' } },
      resBad,
      nextBad,
    );
    expect(resBad.statusCode).toBe(403);
    expect(nextBad).not.toHaveBeenCalled();

    const resOk = makeRes();
    const nextOk = vi.fn();
    enforceSameOrigin(
      {
        headers: {
          host: 'presupuestos.iotek.dydns.io',
          origin: 'https://presupuestos.iotek.dydns.io',
        },
      },
      resOk,
      nextOk,
    );
    expect(nextOk).toHaveBeenCalledOnce();
  });
});

describe('adminUpdatesController handlers', () => {
  const adminUser = {
    id: 1,
    nombre: 'Admin IOTEK',
    email: 'admin@iotek.com.ar',
    password: 'hashed-password',
  };

  it('returns 503 when web updater is disabled', async () => {
    const handlers = createAdminUpdatesHandlers({ isEnabledFn: () => false });
    const res = makeRes();
    await handlers.getUpdateStatus({ adminUser }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe('UPDATER_DISABLED');
  });

  it('rejects invalid jobId and missing Idempotency-Key / wrong password on apply', async () => {
    const handlers = createAdminUpdatesHandlers({
      isEnabledFn: () => true,
      bcryptCompare: async (plain) => plain === 'correct-pass',
      client: {
        startApply: vi.fn(),
      },
    });

    const resBadJob = makeRes();
    await handlers.getUpdateJob({ params: { jobId: '../etc/passwd' } }, resBadJob);
    expect(resBadJob.statusCode).toBe(400);

    const resNoIdemp = makeRes();
    await handlers.startUpdateApply(
      {
        adminUser,
        headers: {},
        body: { candidateId: 'a'.repeat(32), password: 'correct-pass' },
      },
      resNoIdemp,
    );
    expect(resNoIdemp.statusCode).toBe(400);

    const resBadPass = makeRes();
    await handlers.startUpdateApply(
      {
        adminUser,
        headers: { 'idempotency-key': 'idem-key-1234' },
        body: { candidateId: 'a'.repeat(32), password: 'wrong' },
      },
      resBadPass,
    );
    expect(resBadPass.statusCode).toBe(403);
  });

  it('audits check/apply and reconciles finished jobs across restarts', async () => {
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
      bcryptCompare: async () => true,
      auditLogger,
      client: {
        startCheck: async () => ({ jobId: validJobId, status: 'QUEUED' }),
        startApply: startApplySpy,
        getStatus: async () => ({
          environment: 'DEV',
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

    const resCheck = makeRes();
    await handlers.startUpdateCheck({ adminUser }, resCheck);
    expect(resCheck.statusCode).toBe(202);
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
    expect(auditLogger).toHaveBeenCalledTimes(2);
    // Secrets must never leak to agent payload, persisted audit entry, or HTTP responses
    expect(JSON.stringify(startApplySpy.mock.calls)).not.toContain('super-secret-password');
    expect(JSON.stringify(auditLogger.mock.calls[1][1])).not.toContain('super-secret-password');
    expect(JSON.stringify(resApply.body)).not.toContain('super-secret-password');

    const resStatus = makeRes();
    await handlers.getUpdateStatus({ adminUser }, resStatus);
    expect(resStatus.statusCode).toBe(200);
    expect(auditLogger).toHaveBeenCalledTimes(3);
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

describe('updaterStore and digest validation', () => {
  it('validates release.env digests strictly', () => {
    const ok = validateReleaseEnvContent(`BACKEND_IMAGE=${VALID_BE}\nFRONTEND_IMAGE=${VALID_FE}\n`);
    expect(ok.ok).toBe(true);

    const badReg = validateReleaseEnvContent(
      `BACKEND_IMAGE=docker.io/evil/backend@sha256:${'a'.repeat(64)}\nFRONTEND_IMAGE=${VALID_FE}\n`,
    );
    expect(badReg.ok).toBe(false);
  });

  it('enforces candidate TTL, user binding, concurrency, idempotency, and restart persistence', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'upd-store-'));
    tempDirs.push(dir);
    let nowMs = 1_700_000_000_000;
    const store = createUpdaterStore({
      stateDir: dir,
      candidateTtlMs: 60_000,
      nowFn: () => nowMs,
    });

    const cand = store.registerCandidateFromCheck({
      backendImage: VALID_BE,
      frontendImage: VALID_FE,
      commitShort: '5c61ab7',
      pipelineId: 42,
      requestedById: 1,
    });
    const state = store.loadState();
    state.availableCandidate = cand;
    store.saveState(state);

    // Wrong admin rejected (409)
    const wrongUser = store.createApplyJob({
      candidateId: cand.candidateId,
      idempotencyKey: 'key-wrong-user-1',
      requestedBy: { id: 99, email: 'other@iotek.com.ar' },
      auditId: 'aud-1',
    });
    expect(wrongUser.status).toBe(409);

    // Valid apply creates job
    const apply1 = store.createApplyJob({
      candidateId: cand.candidateId,
      idempotencyKey: 'key-valid-user-1',
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-2',
    });
    expect(apply1.status).toBe(202);
    expect(apply1.deduplicated).toBe(false);

    // Double click with same idempotency key returns same job without duplicating
    const applyDup = store.createApplyJob({
      candidateId: cand.candidateId,
      idempotencyKey: 'key-valid-user-1',
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-3',
    });
    expect(applyDup.status).toBe(202);
    expect(applyDup.deduplicated).toBe(true);
    expect(applyDup.job.jobId).toBe(apply1.job.jobId);

    // Concurrent check rejected while apply is active
    const concurrentCheck = store.createCheckJob({
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-4',
    });
    expect(concurrentCheck.conflict).toBe(true);

    // Re-instantiating store preserves active job across restart
    const restartedStore = createUpdaterStore({
      stateDir: dir,
      candidateTtlMs: 60_000,
      nowFn: () => nowMs,
    });
    expect(restartedStore.getStatus().activeJob?.jobId).toBe(apply1.job.jobId);

    // Expired candidate rejected (409)
    const cand2 = restartedStore.registerCandidateFromCheck({
      backendImage: VALID_BE,
      frontendImage: VALID_FE,
      commitShort: '9999999',
      requestedById: 1,
    });
    const st2 = restartedStore.loadState();
    st2.activeJobId = null;
    st2.availableCandidate = cand2;
    restartedStore.saveState(st2);
    nowMs += 120_000;
    const expiredApply = restartedStore.createApplyJob({
      candidateId: cand2.candidateId,
      idempotencyKey: 'key-expired-1234',
      requestedBy: { id: 1, email: 'admin@iotek.com.ar' },
      auditId: 'aud-5',
    });
    expect(expiredApply.status).toBe(409);
    expect(expiredApply.code).toBe('CANDIDATE_EXPIRED');
  });
});
