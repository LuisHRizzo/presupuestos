import { describe, expect, it, vi } from 'vitest';
import { createGeneralFinanceHandlers } from '../backend/controllers/generalFinanceController.js';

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

describe('generalFinanceController', () => {
  const adminReqUser = { id: 1, nombre: 'Admin IOTEK', role: 'ADMIN' };

  it('rejects general invoice and general expense when assignedUserId is missing or inactive', async () => {
    const handlers = createGeneralFinanceHandlers({
      prismaClient: {
        user: {
          findUnique: async ({ where }) =>
            where.id === 99 ? { id: 99, nombre: 'Inactivo', activo: false } : null,
        },
      },
      auditLogger: vi.fn(async () => {}),
    });

    const resMissingInv = makeRes();
    await handlers.createGeneralInvoice(
      {
        user: adminReqUser,
        body: { direction: 'RECIBIDA', number: '0001-00000010', netAmount: 1000 },
      },
      resMissingInv,
    );
    expect(resMissingInv.statusCode).toBe(400);

    const resInactiveExp = makeRes();
    await handlers.createGeneralExpense(
      {
        user: adminReqUser,
        body: {
          category: 'VIATICOS',
          description: 'Combustible',
          amount: 5000,
          assignedUserId: 99,
        },
      },
      resInactiveExp,
    );
    expect(resInactiveExp.statusCode).toBe(400);
  });

  it('creates general invoice and general expense with projectId: null and active assignedUserId', async () => {
    const createdInvoices = [];
    const createdExpenses = [];
    const auditLogger = vi.fn(async () => {});
    const autoSyncFn = vi.fn();

    const handlers = createGeneralFinanceHandlers({
      prismaClient: {
        user: {
          findUnique: async ({ where }) =>
            where.id === 7 ? { id: 7, nombre: 'Luis Rizzo', activo: true } : null,
        },
        projectInvoice: {
          create: async ({ data }) => {
            const row = { id: 50, ...data };
            createdInvoices.push(row);
            return row;
          },
        },
        projectExpense: {
          create: async ({ data }) => {
            const row = { id: 60, ...data };
            createdExpenses.push(row);
            return row;
          },
        },
      },
      auditLogger,
      autoSyncFn,
      pushInvoiceFn: vi.fn(),
    });

    const resInv = makeRes();
    await handlers.createGeneralInvoice(
      {
        user: adminReqUser,
        body: {
          direction: 'EMITIDA',
          number: '0002-00001234',
          netAmount: 10000,
          supplierId: 3,
          assignedUserId: 7,
        },
      },
      resInv,
    );
    expect(resInv.statusCode).toBe(201);
    expect(createdInvoices[0].projectId).toBeNull();
    expect(createdInvoices[0].direction).toBe('RECIBIDA');
    expect(createdInvoices[0].assignedUserId).toBe(7);
    expect(autoSyncFn).toHaveBeenCalledOnce();

    const resExp = makeRes();
    await handlers.createGeneralExpense(
      {
        user: adminReqUser,
        body: {
          category: 'PEAJES',
          description: 'Autopista',
          amount: 2500,
          assignedUserId: 7,
        },
      },
      resExp,
    );
    expect(resExp.statusCode).toBe(201);
    expect(createdExpenses[0].projectId).toBeNull();
    expect(createdExpenses[0].assignedUserId).toBe(7);
    expect(auditLogger).toHaveBeenCalledTimes(2);
  });
});
