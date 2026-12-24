import { describe, expect, it } from 'vitest';
import { computeSummaryInCurrency } from '../backend/lib/financeHelpers.js';

describe('computeSummaryInCurrency IIBB balance', () => {
  it('computes negative iibbBalance (saldo a favor) while keeping iibbNetPayable at 0', () => {
    const project = {
      currency: 'ARS',
      budgetAmount: 0,
      iibbRatePct: 3.5,
      gananciasRatePct: 30,
      invoices: [
        {
          direction: 'EMITIDA',
          invoiceType: 'FACTURA_A',
          status: 'PAGADA',
          currency: 'ARS',
          exchangeRate: 1,
          netAmount: 2243600,
          ivaAmount: 471156,
          totalAmount: 2714756,
          retencionesIva: 0,
          percepcionesIva: 0,
          retencionesIibb: 43528.6,
          percepcionesIibb: 0,
          retencionesGanancias: 0,
        },
        {
          direction: 'RECIBIDA',
          invoiceType: 'FACTURA_A',
          status: 'PENDIENTE',
          currency: 'ARS',
          exchangeRate: 1,
          netAmount: 7858792,
          ivaAmount: 1650346.32,
          totalAmount: 9509138.32,
          retencionesIva: 0,
          percepcionesIva: 0,
          retencionesIibb: 0,
          percepcionesIibb: 471527.52,
          retencionesGanancias: 0,
        },
      ],
      expenses: [],
      subscriptions: [],
    };

    const summary = computeSummaryInCurrency(project, 'ARS', 1650);
    expect(summary.iibbEstimated).toBe(78526);
    expect(summary.iibbRetPer).toBe(515056.12);
    expect(summary.iibbBalance).toBe(-436530.12);
    expect(summary.iibbNetPayable).toBe(0);
  });
});
