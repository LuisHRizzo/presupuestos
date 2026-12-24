import { formatDate, formatMoney } from './format';
import type { PublicQuote } from '../types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function textBlockToWordHtml(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: string[] = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const line of lines) {
    if (line.startsWith('### ')) {
      closeList();
      out.push(
        `<h3 style="color:#0C3A5E;font-size:10.5pt;margin:10px 0 4px;">${escapeHtml(line.slice(4))}</h3>`,
      );
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul style="margin:4px 0 8px 18px;padding:0;">');
        inList = true;
      }
      out.push(`<li style="margin:2px 0;">${escapeHtml(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      closeList();
      out.push(`<p style="margin:4px 0;">${escapeHtml(line)}</p>`);
    }
  }
  closeList();
  return out.join('\n');
}

export function downloadBudgetDoc(quote: PublicQuote) {
  const {
    numero,
    projectName,
    company,
    client,
    currency,
    items,
    subtotal,
    totalIva,
    total,
    combineOptionTotals,
  } = quote;

  const esIOTEC = quote.modalidad === 'IOTEC';
  const defaultWarranty = esIOTEC
    ? 'Metodología IOTEK: garantía integral de instalación, configuración, puesta en marcha y soporte técnico.'
    : 'Venta Rápida (solo suministro): garantía oficial del fabricante sobre equipamiento. Sin soporte integral en obra.';

  const contentSections = [
    { title: 'Resumen del Proyecto', value: quote.projectDescription },
    { title: 'Objetivos', value: quote.objectives },
    { title: 'Qué vamos a hacer — Solución Propuesta', value: quote.solution },
    { title: 'Alcances Incluidos', value: quote.scope },
    { title: 'Fuera de Alcances / Exclusiones', value: quote.outOfScope },
  ].filter((s) => Boolean(s.value?.trim()));

  const sectionsHtml = contentSections
    .map(
      (s) => `
  <h2 style="color:#0C3A5E;font-size:11.5pt;margin:14px 0 5px;border-bottom:1px solid #cbd5e1;padding-bottom:3px;text-transform:uppercase;">${escapeHtml(s.title)}</h2>
  ${textBlockToWordHtml(s.value!)}`,
    )
    .join('\n');

  const hasGroups = items.some((it) => Boolean(it.optionGroup?.trim()));
  const groupMap = new Map<string, typeof items>();
  if (hasGroups) {
    for (const it of items) {
      const k = it.optionGroup?.trim() || 'General / Común';
      const arr = groupMap.get(k) || [];
      arr.push(it);
      groupMap.set(k, arr);
    }
  }
  const isMultiGroup = hasGroups && groupMap.size > 1;
  const showGrandTotal = !isMultiGroup || Boolean(combineOptionTotals);

  const renderRows = (list: typeof items) =>
    list
      .map((it, idx) => {
        const lineSub = it.subtotal ?? round2(it.precioUnitario * it.cantidad);
        const lineIva = round2(it.totalLinea - lineSub);
        return `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:5px;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:5px;"><strong>${escapeHtml(it.descripcion)}</strong><br/><span style="font-size:8pt;color:#5F717E;">${escapeHtml(it.codigo)}</span></td>
        <td style="border:1px solid #cbd5e1;padding:5px;text-align:center;">${it.cantidad} ${escapeHtml(it.unidad || '')}</td>
        <td style="border:1px solid #cbd5e1;padding:5px;text-align:right;">${formatMoney(it.precioUnitario, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:5px;text-align:right;">${formatMoney(lineIva, currency)} (${it.ivaPct}%)</td>
        <td style="border:1px solid #cbd5e1;padding:5px;text-align:right;"><strong>${formatMoney(it.totalLinea, currency)}</strong></td>
      </tr>`;
      })
      .join('');

  const tableHead = `
    <thead>
      <tr style="background-color:#0C3A5E;color:#ffffff;">
        <th style="border:1px solid #0C3A5E;padding:6px;">Ítem</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:left;">Concepto</th>
        <th style="border:1px solid #0C3A5E;padding:6px;">Cant.</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">P. Unit. Neto</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">IVA</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Total</th>
      </tr>
    </thead>`;

  let economicHtml: string;
  if (isMultiGroup) {
    const summaries = Array.from(groupMap.entries()).map(([rawName, grpItems], idx) => {
      const hasPrefix = /^[A-Z]\.\s/.test(rawName);
      const letter = hasPrefix ? rawName[0] : String.fromCharCode(65 + idx);
      const displayTitle = hasPrefix ? rawName : `${letter}. ${rawName}`;
      const grpSub = round2(grpItems.reduce((a, i) => a + i.subtotal, 0));
      const grpTot = round2(grpItems.reduce((a, i) => a + i.totalLinea, 0));
      const grpIva = round2(grpTot - grpSub);
      return { displayTitle, grpItems, grpSub, grpIva, grpTot };
    });

    const tables = summaries
      .map(
        ({ displayTitle, grpItems, grpSub, grpIva, grpTot }) => `
  <h3 style="color:#0C3A5E;font-size:10.5pt;margin:12px 0 4px;text-transform:uppercase;">${escapeHtml(displayTitle)}</h3>
  <table style="width:100%;border-collapse:collapse;font-size:9pt;">
    ${tableHead}
    <tbody>
      ${renderRows(grpItems)}
      <tr style="background-color:#F3F6F8;font-weight:bold;color:#0C3A5E;">
        <td colspan="3" style="border:1px solid #cbd5e1;padding:6px;text-align:right;">Subtotal ${escapeHtml(displayTitle)}:</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${formatMoney(grpSub, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${formatMoney(grpIva, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${formatMoney(grpTot, currency)}</td>
      </tr>
    </tbody>
  </table>`,
      )
      .join('');

    const compRows = summaries
      .map(
        ({ displayTitle, grpSub, grpIva, grpTot }) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(displayTitle)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${formatMoney(grpSub, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${formatMoney(grpIva, currency)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;"><strong>${formatMoney(grpTot, currency)}</strong></td>
      </tr>`,
      )
      .join('');

    economicHtml = `${tables}
  <h3 style="color:#0C3A5E;font-size:10.5pt;margin:14px 0 4px;text-transform:uppercase;">Resumen Comparativo (${currency})</h3>
  <table style="width:100%;border-collapse:collapse;font-size:9.5pt;">
    <thead>
      <tr style="background-color:#0C3A5E;color:#ffffff;">
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:left;">Alternativa / Opción</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Subtotal Neto</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">IVA</th>
        <th style="border:1px solid #0C3A5E;padding:6px;text-align:right;">Total (IVA incl.)</th>
      </tr>
    </thead>
    <tbody>${compRows}</tbody>
  </table>
  ${
    !showGrandTotal
      ? '<p style="font-size:8.5pt;color:#5F717E;margin-top:4px;">Valores expresados por alternativa independiente. El total corresponde a la opción seleccionada.</p>'
      : ''
  }`;
  } else {
    economicHtml = `
  <table style="width:100%;border-collapse:collapse;font-size:9pt;margin-top:8px;">
    ${tableHead}
    <tbody>${renderRows(items)}</tbody>
  </table>`;
  }

  const grandTotalHtml = showGrandTotal
    ? `<div style="margin-top:10px;text-align:right;font-size:10pt;">
        <div>Subtotal Neto: <strong>${formatMoney(subtotal, currency)}</strong></div>
        <div>IVA: <strong>${formatMoney(totalIva, currency)}</strong></div>
        <div style="font-size:12pt;color:#0C3A5E;margin-top:3px;">TOTAL (${currency}): <strong>${formatMoney(total, currency)}</strong></div>
      </div>`
    : '';

  const htmlDoc = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /><title>Presupuesto ${escapeHtml(numero)}</title></head>
<body style="font-family:Calibri, Arial, sans-serif; font-size:10pt; color:#071A2B; line-height:1.45;">
  <div style="border-bottom:3px solid #29A8DC; padding-bottom:8px; margin-bottom:14px;">
    <div style="font-size:15pt; font-weight:bold; color:#071A2B;">${escapeHtml(company.companyName)} — PRESUPUESTO ${escapeHtml(numero)}</div>
    <div style="font-size:8.5pt; color:#5F717E;">CUIT ${escapeHtml(company.companyCuit || '30-71830403-9')} • Emisión: ${formatDate(quote.createdAt)}${quote.validUntil ? ` • Válido hasta: ${formatDate(quote.validUntil)}` : ''}</div>
    <div style="font-size:10.5pt; font-weight:bold; color:#0C3A5E; margin-top:4px;">${escapeHtml(projectName || `Presupuesto ${numero}`)}${client ? ` — ${escapeHtml(client.nombre)}` : ''}</div>
  </div>
  ${sectionsHtml}
  <h2 style="color:#0C3A5E;font-size:11.5pt;margin:16px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:3px;text-transform:uppercase;">Detalle Económico (${currency})</h2>
  ${economicHtml}
  ${grandTotalHtml}
  <div style="margin-top:16px;padding:10px;background-color:#F3F6F8;border:1px solid #cbd5e1;font-size:9pt;">
    <strong>Condiciones Comerciales</strong><br/>
    <strong>Forma de pago:</strong> ${escapeHtml(quote.paymentTerms?.trim() || 'A convenir según confirmación.')}<br/>
    <strong>Plazo de entrega / ejecución:</strong> ${escapeHtml(quote.deliveryTime?.trim() || 'A coordinar al confirmar la orden.')}<br/>
    <strong>Validez:</strong> ${quote.validUntil ? `Hasta el ${formatDate(quote.validUntil)}.` : '15 días corridos.'}<br/>
    <strong>Garantía y soporte:</strong> ${escapeHtml(quote.warrantyTerms?.trim() || defaultWarranty)}
    ${quote.notes?.trim() ? `<br/><strong>Observaciones:</strong> ${escapeHtml(quote.notes)}` : ''}
  </div>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', htmlDoc], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Presupuesto-${numero || 'borrador'}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}
