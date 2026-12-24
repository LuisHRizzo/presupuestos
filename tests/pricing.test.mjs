import { describe, expect, it } from 'vitest';
import {
  calcQuoteCommissionBase,
  getEffectiveQuoteItems,
  getQuoteOptionGroups,
} from '../backend/lib/pricing.js';

const multiOptionItems = [
  {
    optionGroup: 'Opción A',
    cantidad: 2,
    costoBaseUsd: 100,
    precioReferenciaUsd: 130,
  },
  {
    optionGroup: 'Opción B',
    cantidad: 1,
    costoBaseUsd: 500,
    precioReferenciaUsd: 650,
  },
];

describe('pricing option-group helpers', () => {
  it('extracts unique option groups in insertion order', () => {
    expect(
      getQuoteOptionGroups([
        { optionGroup: 'Opción A' },
        { optionGroup: 'Opción A' },
        { optionGroup: '' },
        { optionGroup: 'Opción B' },
      ]),
    ).toEqual(['Opción A', 'Opción B']);
  });

  it('filters effective items by selectedOptionGroup when combineOptionTotals is false', () => {
    const effective = getEffectiveQuoteItems({
      selectedOptionGroup: 'Opción A',
      combineOptionTotals: false,
      items: multiOptionItems,
    });
    expect(effective).toHaveLength(1);
    expect(effective[0].optionGroup).toBe('Opción A');
  });

  it('returns all items when combineOptionTotals is true or selectedOptionGroup is null', () => {
    expect(
      getEffectiveQuoteItems({
        selectedOptionGroup: 'Opción A',
        combineOptionTotals: true,
        items: multiOptionItems,
      }),
    ).toHaveLength(2);

    expect(
      getEffectiveQuoteItems({
        selectedOptionGroup: null,
        combineOptionTotals: false,
        items: multiOptionItems,
      }),
    ).toHaveLength(2);
  });

  it('calculates commission base strictly on selectedOptionGroup', () => {
    const baseA = calcQuoteCommissionBase({
      currency: 'USD',
      selectedOptionGroup: 'Opción A',
      combineOptionTotals: false,
      items: multiOptionItems,
    });
    expect(baseA.extraBaseAmount).toBe(260);
    expect(baseA.totalCost).toBe(200);
    expect(baseA.selectedOptionGroup).toBe('Opción A');
    expect(baseA.availableOptionGroups).toEqual(['Opción A', 'Opción B']);

    const baseB = calcQuoteCommissionBase({
      currency: 'USD',
      selectedOptionGroup: 'Opción B',
      combineOptionTotals: false,
      items: multiOptionItems,
    });
    expect(baseB.extraBaseAmount).toBe(650);
    expect(baseB.totalCost).toBe(500);

    const baseAll = calcQuoteCommissionBase({
      currency: 'USD',
      selectedOptionGroup: null,
      combineOptionTotals: false,
      items: multiOptionItems,
    });
    expect(baseAll.extraBaseAmount).toBe(910);

    const baseCombined = calcQuoteCommissionBase({
      currency: 'USD',
      selectedOptionGroup: 'Opción A',
      combineOptionTotals: true,
      items: multiOptionItems,
    });
    expect(baseCombined.extraBaseAmount).toBe(910);
  });
});
