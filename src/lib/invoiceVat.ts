import { round2 } from './format';
import type { InvoiceVatLine } from '../types';

export const VAT_RATE_OPTIONS = [21, 10.5, 27, 5, 2.5, 0] as const;

export interface VatRowDraft {
  ratePct: string;
  netAmount: string;
}

export const DEFAULT_VAT_ROWS: VatRowDraft[] = [{ ratePct: '21', netAmount: '' }];

export function summarizeVatRows(rows: VatRowDraft[]) {
  const breakdown: InvoiceVatLine[] = rows
    .map((row) => {
      const ratePct = Math.max(0, Number(row.ratePct) || 0);
      const netAmount = round2(Math.max(0, Number(row.netAmount) || 0));
      return {
        ratePct,
        netAmount,
        ivaAmount: round2(netAmount * (ratePct / 100)),
      };
    })
    .filter((item) => item.netAmount > 0);

  const netAmount = round2(breakdown.reduce((acc, item) => acc + item.netAmount, 0));
  const ivaAmount = round2(breakdown.reduce((acc, item) => acc + (item.ivaAmount ?? 0), 0));
  const effectiveRatePct =
    breakdown.length === 1
      ? breakdown[0].ratePct
      : netAmount > 0
        ? round2((ivaAmount / netAmount) * 100)
        : Number(rows[0]?.ratePct) || 0;

  return {
    netAmount,
    ivaAmount,
    effectiveRatePct,
    breakdown,
  };
}
