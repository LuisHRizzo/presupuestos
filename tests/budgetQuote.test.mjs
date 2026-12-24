import { describe, expect, it } from 'vitest';
import { parseBudgetAiResponse } from '../backend/services/budgetAiService.js';
import { buildSanitizedOfferPayload } from '../backend/services/offerLetterService.js';
import { sanitizePublicQuote } from '../backend/lib/quoteHelpers.js';
import {
  createQuoteSchema,
  generateBudgetContentSchema,
} from '../backend/validators/quoteSchemas.js';

describe('parseBudgetAiResponse', () => {
  it('parses valid JSON wrapped in think tags and markdown fences', () => {
    const raw = `<think>thinking...</think>
\`\`\`json
{
  "projectDescription": "Instalación integral de CCTV IP.",
  "objectives": "- Monitorear accesos",
  "solution": "### Opción A\\n- Cámaras IP en red local",
  "scope": "- Provisión e instalación",
  "outOfScope": "- Obra civil"
}
\`\`\``;
    const result = parseBudgetAiResponse(raw);
    expect(result).toEqual({
      projectDescription: 'Instalación integral de CCTV IP.',
      objectives: '- Monitorear accesos',
      solution: '### Opción A\n- Cámaras IP en red local',
      scope: '- Provisión e instalación',
      outOfScope: '- Obra civil',
    });
  });

  it('throws 502 error on empty or invalid JSON output', () => {
    expect(() => parseBudgetAiResponse('')).toThrow();
    expect(() => parseBudgetAiResponse('no es json')).toThrow();
    expect(() => parseBudgetAiResponse('{}')).toThrow();
  });
});

describe('sanitizePublicQuote', () => {
  it('exposes public budget fields and omits internal costs and markups', () => {
    const quote = {
      numero: 'IOT-2026-0001',
      version: 1,
      status: 'DRAFT',
      documentType: 'PRESUPUESTO',
      modalidad: 'IOTEC',
      currency: 'USD',
      exchangeRate: 1,
      referenceMarkupPct: 35,
      sellerMarkupPct: 15,
      projectName: 'CCTV Depósito',
      projectDescription: 'Resumen del proyecto',
      objectives: '- Objetivo 1',
      scope: '- Alcance 1',
      outOfScope: '- Exclusión 1',
      solution: null,
      paymentTerms: '50% anticipo / 50% contra entrega',
      deliveryTime: '10 días hábiles',
      warrantyTerms: '12 meses',
      proposalData: null,
      offerLetter: null,
      notes: 'Nota pública',
      validUntil: new Date('2026-12-31T00:00:00.000Z'),
      subtotal: 1000,
      totalIva: 210,
      total: 1210,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      client: null,
      user: { nombre: 'Vendedor', email: 'v@iotek.com.ar' },
      items: [
        {
          id: 1,
          itemType: 'PRODUCT',
          codigo: 'CAM-01',
          descripcion: 'Cámara IP',
          marca: 'Hikvision',
          unidad: 'unidad',
          optionGroup: null,
          costoBaseUsd: 50,
          referenceMarkupPct: 35,
          precioReferenciaUsd: 67.5,
          precioUnitario: 100,
          descuentoPct: 0,
          ivaPct: 21,
          ivaAmount: 21,
          cantidad: 10,
          subtotal: 1000,
          totalLinea: 1210,
        },
      ],
    };

    const pub = sanitizePublicQuote(quote, {});
    expect(pub.documentType).toBe('PRESUPUESTO');
    expect(pub.objectives).toBe('- Objetivo 1');
    expect(pub.combineOptionTotals).toBe(false);
    expect(pub.paymentTerms).toBe('50% anticipo / 50% contra entrega');
    expect(pub.deliveryTime).toBe('10 días hábiles');
    expect(pub.warrantyTerms).toBe('12 meses');
    expect(pub.referenceMarkupPct).toBeUndefined();
    expect(pub.sellerMarkupPct).toBeUndefined();
    expect(pub.items[0].costoBaseUsd).toBeUndefined();
    expect(pub.items[0].precioReferenciaUsd).toBeUndefined();
  });
});

describe('quoteSchemas', () => {
  it('defaults documentType to PRESUPUESTO and accepts YYYY-MM-DD validUntil', () => {
    const parsed = createQuoteSchema.parse({
      validUntil: '2026-12-31',
      objectives: '- Objetivo A',
      paymentTerms: 'Contado',
      items: [{ itemType: 'EXTRA', descripcion: 'Cableado', cantidad: 1 }],
    });
    expect(parsed.documentType).toBe('PRESUPUESTO');
    expect(parsed.objectives).toBe('- Objetivo A');
    expect(parsed.paymentTerms).toBe('Contado');
  });

  it('validates generateBudgetContentSchema with objectives', () => {
    const parsed = generateBudgetContentSchema.parse({
      objectives: '- Reducir mermas',
      items: [{ descripcion: 'Cámara', cantidad: 2, precioUnitario: 100, totalLinea: 242 }],
      subtotal: 200,
      totalIva: 42,
      total: 242,
    });
    expect(parsed.objectives).toBe('- Reducir mermas');
  });
});

describe('buildSanitizedOfferPayload multi-option handling', () => {
  const baseInput = {
    currency: 'USD',
    items: [
      {
        descripcion: 'Opción A',
        cantidad: 1,
        optionGroup: 'Opción 1',
        precioUnitario: 100,
        ivaPct: 21,
        totalLinea: 121,
      },
      {
        descripcion: 'Opción B',
        cantidad: 1,
        optionGroup: 'Opción 2',
        precioUnitario: 200,
        ivaPct: 21,
        totalLinea: 242,
      },
    ],
    subtotal: 300,
    totalIva: 63,
    total: 363,
  };

  it('omits combined solucionIntegral when combineOptionTotals is false', () => {
    const payload = buildSanitizedOfferPayload({ ...baseInput, combineOptionTotals: false }, {});
    expect(payload.tipoOpciones).toBe('ALTERNATIVAS_EXCLUYENTES');
    expect(payload.resumenComparativo.solucionIntegral).toBeUndefined();
    expect(payload.totales).toBeUndefined();
  });

  it('includes solucionIntegral when combineOptionTotals is true', () => {
    const payload = buildSanitizedOfferPayload({ ...baseInput, combineOptionTotals: true }, {});
    expect(payload.tipoOpciones).toBe('MODULOS_ACUMULABLES');
    expect(payload.resumenComparativo.solucionIntegral.total).toBe(363);
    expect(payload.totales.total).toBe(363);
  });
});
