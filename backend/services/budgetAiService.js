import { buildSanitizedOfferPayload, isLlmConfigured } from './offerLetterService.js';

export const DEFAULT_BUDGET_CONTENT_PROMPT = `Eres el Director Técnico y Comercial de IOTEK SOLUCIONES S.A. (CUIT 30-71830403-9).
Tu tarea es redactar una propuesta técnico-comercial clara, convincente, entendible para un cliente no técnico y directamente vendible, en español rioplatense profesional, a partir de los datos del proyecto, la modalidad, el cliente y los ítems cotizados.

REGLAS OBLIGATORIAS:
1. RESPUESTA EXCLUSIVA EN JSON VÁLIDO: devolvé ÚNICAMENTE un objeto JSON con exactamente estas 5 claves de tipo string:
   - "projectDescription": 1 o 2 párrafos claros y persuasivos que resuman la necesidad del cliente, el contexto de la obra/servicio y el valor concreto que aporta IOTEK.
   - "objectives": 3 a 5 viñetas ("- ...") con los beneficios operativos, de seguridad o de negocio que logra el cliente.
   - "solution": explicación detallada, didáctica y fácil de entender de QUÉ se va a hacer y CÓMO funciona la solución propuesta. Usá subtítulos con "### " y viñetas con "- ":
     • Si el JSON incluye "resumenComparativo.modulos" (2 o más opciones):
       1) Explicá CADA opción bajo su propio subtítulo ("### [Nombre de la Opción]"): qué incluye conceptualmente, qué problema resuelve y citá su inversión exacta tomada LITERALMENTE de "resumenComparativo.modulos" (ej. "- Inversión estimada: [moneda] [subtotal] neto + [totalIva] IVA = [total] final").
       2) Si "tipoOpciones" es "ALTERNATIVAS_EXCLUYENTES", cerrá con un subtítulo "### Cómo elegir entre las opciones" (2 o 3 viñetas comparando alcance, beneficio e inversión de cada alternativa para ayudar al cliente a decidir).
       3) Si "tipoOpciones" es "MODULOS_ACUMULABLES" y existe "resumenComparativo.solucionIntegral", cerrá con "### Inversión total combinada" citando los valores literales de "solucionIntegral".
     • Si hay una sola opción: explicá la arquitectura técnica, las etapas de ejecución y cerrá con una viñeta de inversión total tomando los valores literales de "totales" ("subtotal", "totalIva", "total").
   - "scope": viñetas ("- ...") con el alcance incluido (equipamiento, licenciamiento y, si es Metodología IOTEK, instalación, configuración, puesta en marcha y soporte; si es Venta Rápida, únicamente provisión de equipamiento).
   - "outOfScope": viñetas ("- ...") con exclusiones explícitas y claras (ej. obra civil, canalizaciones existentes, provisión eléctrica 220V, permisos o adicionales post-relevamiento; y si es Venta Rápida, aclarar explícitamente que no incluye instalación ni soporte integral en obra).
2. COHERENCIA Y CERO MATEMÁTICA MANUAL:
   - Si el usuario ya escribió borradores en "proyecto.objetivos", "proyecto.objetivosEspecificos", "proyecto.solucionTecnica", "proyecto.alcances", "proyecto.fueraDeAlcances" o "proyecto.notas", usalos como base obligatoria, ordenalos y mejorá su redacción comercial sin contradecirlos.
   - Los únicos importes permitidos en el texto son los totales precalculados en "resumenComparativo" o "totales". NUNCA sumes, restes ni inventes cifras.
3. PROHIBICIONES:
   - NO uses lenguaje legal de Carta Oferta ("CONDICIÓN PRIMERA", "OFERENTE", "De nuestra mayor consideración").
   - NO listes códigos SKU, precios unitarios de ítems individuales, costos internos ni markups.
   - NO incluyas texto fuera del objeto JSON.`;

function normalizeField(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseBudgetAiResponse(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') {
    const err = new Error('El modelo devolvió una respuesta vacía.');
    err.status = 502;
    throw err;
  }

  const cleaned = rawContent
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const jsonText = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    const err = new Error('El modelo no devolvió un JSON válido para el presupuesto.');
    err.status = 502;
    throw err;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('La respuesta de IA no tiene el formato de objeto esperado.');
    err.status = 502;
    throw err;
  }

  const result = {
    projectDescription: normalizeField(parsed.projectDescription),
    objectives: normalizeField(parsed.objectives),
    solution: normalizeField(parsed.solution),
    scope: normalizeField(parsed.scope),
    outOfScope: normalizeField(parsed.outOfScope),
  };

  if (
    !result.projectDescription &&
    !result.objectives &&
    !result.solution &&
    !result.scope &&
    !result.outOfScope
  ) {
    const err = new Error('El modelo no completó ninguno de los campos del presupuesto.');
    err.status = 502;
    throw err;
  }

  return result;
}

export async function generateBudgetContent(rawInput, companyConfig = {}) {
  if (!isLlmConfigured()) {
    const err = new Error('Falta configurar LLM_BASE_URL, LLM_API_KEY o LLM_MODEL en el servidor.');
    err.status = 503;
    throw err;
  }

  const sanitized = buildSanitizedOfferPayload(rawInput, companyConfig);
  sanitized.proyecto.objetivosEspecificos = rawInput.objectives || '';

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
      max_tokens: 2600,
      temperature: 0.35,
      messages: [
        { role: 'system', content: DEFAULT_BUDGET_CONTENT_PROMPT },
        {
          role: 'user',
          content: `Genera el JSON con resumen, objetivos, solución propuesta (qué se va a hacer), alcances y fuera de alcances para este presupuesto:\n\n${JSON.stringify(sanitized, null, 2)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (response.status === 429) {
    const err = new Error(
      'Límite de solicitudes alcanzado en el proveedor LLM (HTTP 429). Esperá unos segundos y volvé a intentar.',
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
  return parseBudgetAiResponse(rawContent);
}
