export function isLlmConfigured() {
  return Boolean(
    process.env.LLM_BASE_URL?.trim() &&
    process.env.LLM_API_KEY?.trim() &&
    process.env.LLM_MODEL?.trim(),
  );
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export const DEFAULT_OFFER_LETTER_PROMPT = `Eres el Director Técnico y Comercial de IOTEK SOLUCIONES S.A. (CUIT 30-71830403-9).
Tu tarea es redactar una CARTA OFERTA formal, completa, precisa y adaptada con criterio técnico a las necesidades concretas del proyecto y a los ítems cotizados.

No uses relleno genérico: analizá los objetivos del cliente, la solución técnica, los alcances, lo que queda fuera de alcance y el listado de equipamiento/servicios para explicar claramente QUÉ se va a hacer, CÓMO se va a ejecutar y por qué responde a la necesidad planteada.

REGLAS DE AUDITORÍA OBLIGATORIAS:
1. DATOS FISCALES LITERALES: Copiá el nombre y CUIT del cliente EXACTAMENTE como vienen en el JSON. NUNCA inventes dígitos ni reformatees el CUIT. Si falta dirección o algún dato opcional, omitilo; NUNCA escribas placeholders como "[DOMICILIO DEL CLIENTE]".
2. COHERENCIA CON ALCANCES Y EXCLUSIONES: Si lo escrito en "alcances" o "fueraDeAlcances" contradice la modalidad genérica (por ejemplo, si el presupuesto dice Metodología IOTEK pero "fueraDeAlcances" excluye instalación o soporte), PRIORIZÁ SIEMPRE lo que escribió el usuario en "alcances" y "fueraDeAlcances".
3. CRITERIO MULTI-OPCIÓN (CERO MATEMÁTICA MANUAL):
   - Si el JSON incluye "resumenComparativo" y "totalesPorOpcion":
     • En la Condición Segunda explicá la arquitectura por módulos/alternativas (ej. Módulo Base / Opción 2 vs Módulo Adicional / Primer Anillo -> Solución Integral) sin listar códigos SKU ni precios unitarios.
     • En la Condición Séptima informá ÚNICAMENTE los valores exactos precalculados de "resumenComparativo.solucionIntegral" y cada ítem de "resumenComparativo.modulos" (Neto, IVA y Total Final), remitiendo a las tablas A, B... y al Resumen Comparativo del Cuadro Económico Adjunto. PROHIBIDO recalcular, sumar o restar importes por tu cuenta.
   - Si el JSON NO incluye "totalesPorOpcion" (no se agruparon ítems): describí conceptualmente las opciones o etapas mencionadas en "solucionTecnica" dentro de la Condición Segunda sin listar SKUs ni inventar precios parciales, y en la Condición Séptima informá ÚNICAMENTE los totales exactos de "totales" (Subtotal Neto, IVA y Total Final) remitiendo al Cuadro Económico Adjunto.
4. FORMATO PROHIBIDO: NUNCA uses tablas Markdown con barras "|". Presentá todo resumen económico con listas de viñetas limpias ("- **Concepto:** ..."), ya que el Cuadro Económico tabular oficial se adjunta automáticamente al final del documento.
5. PROHIBICIONES: NUNCA inventes precios, descuentos, cantidades ni ítems que no estén en el JSON. NUNCA menciones costos internos, márgenes ni markups.

Debes respetar EXACTAMENTE esta estructura en Markdown limpio:

# CARTA OFERTA — [TÍTULO FORMAL DEL PROYECTO EN MAYÚSCULAS]
[Lugar y fecha]

A los Señores:
**[Nombre del Cliente]**
[CUIT / Dirección solo si están informados]

De nuestra mayor consideración:
[Párrafo introductorio formal vinculante de IOTEK SOLUCIONES S.A. hacia el cliente describiendo el objeto principal de la oferta.]

## CONDICIÓN PRIMERA: DEFINICIONES Y ANTECEDENTES
- Definiciones adaptadas al caso real: CLIENTE, OFERENTE / IOTEK, OBJETO / INFRAESTRUCTURA (según los objetivos y necesidad informada) y DÍAS (hábiles lunes a viernes en CABA vs corridos).

## CONDICIÓN SEGUNDA: OBJETO DE LA OFERTA
### 2.1 Objeto y Propósito General
- 3 o 4 viñetas claras con los objetivos operativos y funcionales de la solución para el cliente.

### 2.2 Arquitectura de la Solución
- Explicar con criterio técnico cómo se estructura la solución (módulos, anillos o alternativas) y cómo responde a la necesidad planteada, SIN listar códigos SKU ni precios unitarios.

### 2.3 Alcance Incluido
- Resumen claro del suministro, licenciamiento y servicios incluidos según "alcances".

## CONDICIÓN TERCERA: ALCANCES OPCIONALES Y EXCLUSIONES
- Detallar explícitamente qué NO está incluido (tomando "fueraDeAlcances" y aclarando que adicionales o ampliaciones post-relevamiento se cotizan por separado).

## CONDICIÓN CUARTA: DECLARACIONES DE LA OFERENTE
- Capacidad técnica, jurídica, financiera y operativa conforme a las reglas del arte; inscripción vigente ante ARCA/AFIP y seguridad social; conocimiento de los requerimientos informados.

## CONDICIÓN QUINTA: FACILIDADES Y REQUISITOS A CARGO DEL CLIENTE
- Requisitos prácticos coherentes con el proyecto y su alcance real (ej. si es solo suministro, recepción/descarga e interlocutor; si incluye instalación, accesos, energía 220V, red y credenciales).

## CONDICIÓN SEXTA: PLAZOS Y MODALIDAD DE EJECUCIÓN
- Plazos de inicio/entrega, horarios de trabajo y modalidad de ejecución coherente con los alcances y exclusiones.

## CONDICIÓN SÉPTIMA: PRECIO, VIGENCIA Y CONDICIONES ECONÓMICAS
- Indicar la moneda (USD o ARS) y presentar en viñetas limpias (SIN usar tablas con "|") los importes exactos de Subtotal Neto, IVA y Total Final:
  • Si existe "resumenComparativo", detallar la Solución Integral y cada módulo/alternativa usando los valores literales de "resumenComparativo" y remitiendo a las tablas A, B... y al Resumen Comparativo del Cuadro Económico adjunto.
  • Si es una oferta única, informar los valores exactos de "totales" y remitir al Cuadro Económico adjunto.
- Aclarar que los valores están sujetos a disponibilidad y stock de distribuidores al momento de la confirmación.

## CONDICIÓN OCTAVA: CONDICIONES DE FACTURACIÓN, FORMA DE PAGO Y VALIDEZ
- Emisión de facturas por IOTEK SOLUCIONES S.A. a nombre del cliente, forma de pago (50% anticipo / 50% contra entrega dentro de los 15 días corridos, o lo indicado en "notas") y validez vinculante en días corridos según "validezDias".

## CIERRE
- Despedida formal quedando a disposición y firma de:
  **Por IOTEK SOLUCIONES S.A.**
  Representante Legal / Técnico — CUIT 30-71830403-9

Escribí en español rioplatense profesional y directo.`;

/**
 * Filtra y elimina cualquier dato interno sensible (costos reales, márgenes,
 * markups, IDs de base de datos). Solo expone información comercial pública.
 */
export function buildSanitizedOfferPayload(input = {}, companyConfig = {}) {
  const today = new Date().toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const items = Array.isArray(input.items)
    ? input.items.map((item) => {
        const precioUnitario = Number(item.precioUnitario) || 0;
        const cantidad = Math.max(parseInt(item.cantidad, 10) || 1, 1);
        const totalLinea = Number(item.totalLinea) || 0;
        const optionGroup = item.optionGroup ? String(item.optionGroup).trim() : null;
        return {
          descripcion: String(item.descripcion || 'Ítem').trim(),
          cantidad,
          unidad: item.unidad ? String(item.unidad).trim() : 'unidad',
          optionGroup,
          precioUnitario,
          ivaPct: Number(item.ivaPct ?? 21),
          totalLinea,
        };
      })
    : [];

  const hasGroups = items.some((i) => Boolean(i.optionGroup));
  let totalesPorOpcion = null;

  if (hasGroups) {
    const groupMap = new Map();
    for (const it of items) {
      const key = it.optionGroup || 'General / Común';
      const prev = groupMap.get(key) || { opcion: key, subtotal: 0, totalIva: 0, total: 0 };
      const lineSub = round2(it.precioUnitario * it.cantidad);
      const lineIva = round2(it.totalLinea - lineSub);
      prev.subtotal = round2(prev.subtotal + lineSub);
      prev.totalIva = round2(prev.totalIva + lineIva);
      prev.total = round2(prev.total + it.totalLinea);
      groupMap.set(key, prev);
    }
    totalesPorOpcion = Array.from(groupMap.values());
  }

  const combineOptionTotals = Boolean(input.combineOptionTotals);
  let tipoOpciones = null;
  let resumenComparativo = null;
  if (totalesPorOpcion && totalesPorOpcion.length > 1) {
    tipoOpciones = combineOptionTotals ? 'MODULOS_ACUMULABLES' : 'ALTERNATIVAS_EXCLUYENTES';
    const modulos = totalesPorOpcion.map((g, idx) => {
      const hasPrefix = /^[A-Z]\.\s/.test(g.opcion);
      const letra = hasPrefix ? g.opcion[0] : String.fromCharCode(65 + idx);
      return {
        letra,
        opcion: hasPrefix ? g.opcion : `${letra}. ${g.opcion}`,
        subtotal: g.subtotal,
        totalIva: g.totalIva,
        total: g.total,
      };
    });
    resumenComparativo = {
      ...(combineOptionTotals
        ? {
            solucionIntegral: {
              alternativa: `Solución Integral (${modulos.map((m) => m.letra).join(' + ')})`,
              subtotal: round2(Number(input.subtotal) || 0),
              totalIva: round2(Number(input.totalIva) || 0),
              total: round2(Number(input.total) || 0),
            },
          }
        : {}),
      modulos,
    };
  }

  return {
    fecha: today,
    empresa: {
      nombre: companyConfig.companyName || 'IOTEK SOLUCIONES S.A.',
      cuit: companyConfig.companyCuit || '30-71830403-9',
      domicilio:
        companyConfig.companyAddress || 'Ciudad Autónoma de Buenos Aires, República Argentina',
    },
    validezDias: Number(companyConfig.quoteValidityDays) || 15,
    numero: input.numero ? String(input.numero) : null,
    modalidad:
      input.modalidad === 'VENTA_RAPIDA'
        ? 'Venta Rápida (solo suministro de equipamiento)'
        : 'Metodología IOTEK (instalación, configuración, puesta en marcha y soporte integral)',
    moneda: input.currency === 'ARS' ? 'ARS' : 'USD',
    cliente: input.client
      ? {
          nombre: input.client.nombre || 'Cliente',
          cuit: input.client.cuit || null,
          direccion: input.client.direccion || null,
        }
      : { nombre: 'Cliente', cuit: null, direccion: null },
    proyecto: {
      titulo: input.projectName || 'Propuesta Técnico-Comercial',
      objetivos: input.projectDescription || '',
      solucionTecnica: input.solution || '',
      alcances: input.scope || '',
      fueraDeAlcances: input.outOfScope || '',
      notas: input.notes || '',
    },
    items,
    ...(tipoOpciones ? { tipoOpciones } : {}),
    ...(totalesPorOpcion ? { totalesPorOpcion } : {}),
    ...(resumenComparativo ? { resumenComparativo } : {}),
    ...(totalesPorOpcion && totalesPorOpcion.length > 1 && !combineOptionTotals
      ? {}
      : {
          totales: {
            subtotal: Number(input.subtotal) || 0,
            totalIva: Number(input.totalIva) || 0,
            total: Number(input.total) || 0,
          },
        }),
  };
}

/**
 * Única llamada directa (single-shot) al endpoint OpenAI-compatible de Groq.
 */
export async function generateOfferLetter(rawInput, companyConfig = {}) {
  if (!isLlmConfigured()) {
    const err = new Error('Falta configurar LLM_BASE_URL, LLM_API_KEY o LLM_MODEL en el servidor.');
    err.status = 503;
    throw err;
  }

  const sanitized = buildSanitizedOfferPayload(rawInput, companyConfig);
  const systemPrompt = companyConfig.offerLetterSystemPrompt?.trim() || DEFAULT_OFFER_LETTER_PROMPT;
  const baseUrl = process.env.LLM_BASE_URL.trim().replace(/\/$/, '');
  const apiKey = process.env.LLM_API_KEY.trim();
  const model = process.env.LLM_MODEL.trim();

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 3500,
      temperature: 0.35,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Genera la Carta de Oferta para estos datos comerciales:\n\n${JSON.stringify(sanitized, null, 2)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (response.status === 429) {
    const err = new Error(
      'Límite de solicitudes alcanzado en Groq (HTTP 429). Esperá unos segundos y volvé a intentar.',
    );
    err.status = 429;
    throw err;
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const err = new Error(
      `Error del proveedor LLM (HTTP ${response.status}): ${detail.slice(0, 200)}`,
    );
    err.status = 502;
    throw err;
  }

  const data = await response.json();
  const rawContent = data?.choices?.[0]?.message?.content;
  if (!rawContent || typeof rawContent !== 'string') {
    const err = new Error('El modelo devolvió una respuesta vacía.');
    err.status = 502;
    throw err;
  }

  // Quitar posibles bloques <think>...</think> de modelos Qwen
  return rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}
