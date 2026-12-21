import { formatMoney } from './format';
import type { Currency } from '../types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInlineMarkdown(line: string): string {
  return escapeHtml(line)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+?)\*/g, '<em>$1</em>');
}

function markdownToWordHtml(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;
  let tableRows: string[][] = [];

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  const closeTable = () => {
    if (tableRows.length === 0) return;
    const cleanRows = tableRows.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c.trim())));
    if (cleanRows.length > 0) {
      const [head, ...body] = cleanRows;
      out.push(
        '<table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:9.5pt;">',
      );
      out.push(
        `<thead><tr style="background-color:#0C3A5E;color:#ffffff;">${head
          .map(
            (c) =>
              `<th style="border:1px solid #0C3A5E;padding:6px;text-align:left;">${formatInlineMarkdown(c)}</th>`,
          )
          .join('')}</tr></thead>`,
      );
      out.push('<tbody>');
      body.forEach((row) => {
        out.push(
          `<tr>${row
            .map(
              (c) =>
                `<td style="border:1px solid #cbd5e1;padding:6px;">${formatInlineMarkdown(c)}</td>`,
            )
            .join('')}</tr>`,
        );
      });
      out.push('</tbody></table>');
    }
    tableRows = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      closeTable();
      continue;
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      closeList();
      tableRows.push(
        line
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim()),
      );
      continue;
    }

    closeTable();

    if (line.startsWith('### ')) {
      closeList();
      out.push(
        `<h3 style="color:#0C3A5E;font-size:12pt;margin:12px 0 4px;">${formatInlineMarkdown(line.slice(4))}</h3>`,
      );
    } else if (line.startsWith('## ')) {
      closeList();
      out.push(
        `<h2 style="color:#071A2B;font-size:13pt;margin:14px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:3px;">${formatInlineMarkdown(line.slice(3))}</h2>`,
      );
    } else if (line.startsWith('# ')) {
      closeList();
      out.push(
        `<h1 style="color:#071A2B;font-size:15pt;margin:14px 0 8px;">${formatInlineMarkdown(line.slice(2))}</h1>`,
      );
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul style="margin:6px 0 8px 18px;padding:0;">');
        inList = true;
      }
      out.push(
        `<li style="margin:3px 0;">${formatInlineMarkdown(line.replace(/^[-*•]\s+/, ''))}</li>`,
      );
    } else {
      closeList();
      out.push(`<p style="margin:6px 0;">${formatInlineMarkdown(line)}</p>`);
    }
  }

  closeList();
  closeTable();
  return out.join('\n');
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface ExportOfferLetterDocParams {
  numero?: string;
  projectName?: string;
  companyName?: string;
  companyCuit?: string;
  clientName?: string;
  currency: Currency;
  items: {
    codigo: string;
    descripcion: string;
    cantidad: number;
    unidad?: string | null;
    optionGroup?: string | null;
    precioUnitario: number;
    subtotal?: number;
    ivaPct: number;
    totalLinea: number;
  }[];
  subtotal: number;
  totalIva: number;
  total: number;
  offerLetter: string;
}

export function downloadOfferLetterDoc(params: ExportOfferLetterDocParams) {
  const {
    numero,
    projectName,
    companyName = 'IOTEK SOLUCIONES S.A.',
    companyCuit = '30-71830403-9',
    clientName,
    currency,
    items,
    subtotal,
    totalIva,
    total,
    offerLetter,
  } = params;

  const bodyHtml = markdownToWordHtml(offerLetter);

  const hasGroups = items.some((it) => Boolean(it.optionGroup?.trim()));
  let economicSectionHtml = '';

  if (items.length > 0) {
    const groupMap = new Map<string, typeof items>();
    if (hasGroups) {
      for (const it of items) {
        const k = it.optionGroup?.trim() || 'General / Común';
        const arr = groupMap.get(k) || [];
        arr.push(it);
        groupMap.set(k, arr);
      }
    }

    if (hasGroups && groupMap.size > 1) {
      const groupSummaries = Array.from(groupMap.entries()).map(([rawName, grpItems], gIdx) => {
        const hasPrefix = /^[A-Z]\.\s/.test(rawName);
        const letter = hasPrefix ? rawName[0] : String.fromCharCode(65 + gIdx);
        const displayTitle = hasPrefix ? rawName : `${letter}. ${rawName}`;
        const grpSub = round2(
          grpItems.reduce((a, i) => a + (i.subtotal ?? round2(i.precioUnitario * i.cantidad)), 0),
        );
        const grpTot = round2(grpItems.reduce((a, i) => a + i.totalLinea, 0));
        const grpIva = round2(grpTot - grpSub);
        return { displayTitle, letter, grpItems, grpSub, grpIva, grpTot };
      });

      const nextLetter = String.fromCharCode(65 + groupSummaries.length);
      const sumLabel = groupSummaries.map((g) => g.letter).join(' + ');

      const tablesHtml = groupSummaries
        .map(({ displayTitle, grpItems, grpSub, grpIva, grpTot }) => {
          const itemRows = grpItems
            .map((it, idx) => {
              const lineSub = it.subtotal ?? round2(it.precioUnitario * it.cantidad);
              const lineIva = round2(it.totalLinea - lineSub);
              return `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">
          <strong>${escapeHtml(it.descripcion)}</strong><br/>
          <span style="font-size:8.5pt;color:#5F717E;">${escapeHtml(it.codigo)}</span>
        </td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;white-space:nowrap;">${it.cantidad} ${escapeHtml(it.unidad || '')}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(lineSub, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(lineIva, currency)} (${it.ivaPct}%)</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;"><strong>${formatMoney(it.totalLinea, currency)}</strong></td>
      </tr>`;
            })
            .join('');

          return `
  <h3 style="color:#0C3A5E;font-size:11pt;margin:14px 0 6px;text-transform:uppercase;">${escapeHtml(displayTitle)}</h3>
  <table style="width:100%; border-collapse:collapse; font-size:9.5pt;">
    <thead>
      <tr style="background-color:#0C3A5E; color:#ffffff;">
        <th style="border:1px solid #0C3A5E;padding:6px;">Ítem</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:left;">Concepto</th>
        <th style="border:1px solid #0C3A5E;padding:6px;">Cant.</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Importe Neto (sin IVA)</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">IVA</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Importe Final (IVA incl.)</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
      <tr style="background-color:#F3F6F8; font-weight:bold; color:#0C3A5E;">
        <td colspan="3" style="border:1px solid #cbd5e1;padding:6px;text-align:right;">SUBTOTAL ${escapeHtml(displayTitle.toUpperCase())}:</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(grpSub, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(grpIva, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(grpTot, currency)}</td>
      </tr>
    </tbody>
  </table>`;
        })
        .join('');

      const summaryRows = groupSummaries
        .map(
          ({ displayTitle, grpSub, grpIva, grpTot }) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(displayTitle)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(grpSub, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(grpIva, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;"><strong>${formatMoney(grpTot, currency)}</strong></td>
      </tr>`,
        )
        .join('');

      economicSectionHtml = `
  <h2 style="color:#071A2B;font-size:12pt;margin:18px 0 8px;">Detalle Económico (${currency})</h2>
  ${tablesHtml}
  <h3 style="color:#0C3A5E;font-size:11pt;margin:16px 0 6px;text-transform:uppercase;">${nextLetter}. Resumen Comparativo de Inversión (${currency})</h3>
  <table style="width:100%; border-collapse:collapse; font-size:9.5pt;">
    <thead>
      <tr style="background-color:#0C3A5E; color:#ffffff;">
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:left;">Alternativa / Módulo</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Importe Neto (sin IVA)</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">IVA</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Importe Final (IVA incl.)</th>
      </tr>
    </thead>
    <tbody>
      <tr style="background-color:#e0f2fe; font-weight:bold; color:#071A2B;">
        <td style="border:1px solid #cbd5e1;padding:6px;">Solución Integral (${escapeHtml(sumLabel)})</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(subtotal, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(totalIva, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;color:#0C3A5E;">${formatMoney(total, currency)}</td>
      </tr>
      ${summaryRows}
    </tbody>
  </table>`;
    } else {
      const rowsHtml = items
        .map(
          (it, idx) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">
          <strong>${escapeHtml(it.descripcion)}</strong><br/>
          <span style="font-size:8.5pt;color:#5F717E;">${escapeHtml(it.codigo)}</span>
        </td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;white-space:nowrap;">${it.cantidad} ${escapeHtml(it.unidad || '')}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(it.precioUnitario, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${it.ivaPct}%</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;"><strong>${formatMoney(it.totalLinea, currency)}</strong></td>
      </tr>`,
        )
        .join('');

      economicSectionHtml = `
  <h2 style="color:#071A2B;font-size:12pt;margin:18px 0 8px;">Detalle Económico (${currency})</h2>
  <table style="width:100%; border-collapse:collapse; font-size:9.5pt;">
    <thead>
      <tr style="background-color:#0C3A5E; color:#ffffff;">
        <th style="border:1px solid #0C3A5E;padding:6px;">Ítem</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:left;">Concepto</th>
        <th style="border:1px solid #0C3A5E;padding:6px;">Cant.</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">P. Unit</th>
        <th style="border:1px solid #0C3A5E;padding:6px;">IVA</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr style="background-color:#F3F6F8; font-weight:bold;">
        <td colspan="4" style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Subtotal Neto:</td>
        <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(subtotal, currency)}</td>
      </tr>
      <tr style="background-color:#F3F6F8;">
        <td colspan="4" style="border:1px solid #cbd5e1;padding:6px;text-align:right;">IVA:</td>
        <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(totalIva, currency)}</td>
      </tr>
      <tr style="background-color:#F3F6F8; font-weight:bold; color:#0C3A5E;">
        <td colspan="4" style="border:1px solid #cbd5e1;padding:6px;text-align:right;">TOTAL (${currency}):</td>
        <td colspan="2" style="border:1px solid #cbd5e1;padding:6px;text-align:right;white-space:nowrap;">${formatMoney(total, currency)}</td>
      </tr>
    </tbody>
  </table>`;
    }
  }

  const htmlDoc = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>Carta de Oferta ${escapeHtml(numero || '')}</title>
</head>
<body style="font-family:Calibri, Arial, sans-serif; font-size:10.5pt; color:#071A2B; line-height:1.45;">
  <div style="border-bottom:3px solid #29A8DC; padding-bottom:8px; margin-bottom:16px;">
    <div style="font-size:16pt; font-weight:bold; color:#071A2B;">${escapeHtml(companyName)}</div>
    <div style="font-size:9pt; color:#5F717E;">CUIT ${escapeHtml(companyCuit)} ${numero ? ` • Presupuesto ${escapeHtml(numero)}` : ''} ${clientName ? ` • Cliente: ${escapeHtml(clientName)}` : ''}</div>
    ${projectName ? `<div style="font-size:11pt; font-weight:bold; color:#0C3A5E; margin-top:4px;">${escapeHtml(projectName)}</div>` : ''}
  </div>

  <div>
    ${bodyHtml}
  </div>

  ${economicSectionHtml}

  <div style="margin-top:28px; border-top:1px solid #cbd5e1; padding-top:12px; font-size:9.5pt;">
    <strong>Por ${escapeHtml(companyName)}</strong><br/><br/>
    Firma y Aclaración: ___________________________________<br/>
    CUIT: ${escapeHtml(companyCuit)}
  </div>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', htmlDoc], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Carta-Oferta-${numero || 'borrador'}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}
