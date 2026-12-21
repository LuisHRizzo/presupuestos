/**
 * Plantilla determinística de Propuesta Técnica y Comercial / Carta Oferta
 * Basada en el modelo oficial de IOTEK SOLUCIONES S.A. (sin IA).
 */

export function buildDefaultProposalData(quote, config = {}) {
  const companyName = config.companyName || 'IOTEK SOLUCIONES S.A.';
  const companyCuit = config.companyCuit || '30-71830403-9';
  const companyAddress =
    config.companyAddress || 'Ciudad Autónoma de Buenos Aires, República Argentina';
  const validityDays = config.quoteValidityDays || 15;

  const clientName = quote.client?.nombre || '[NOMBRE / RAZÓN SOCIAL DEL CLIENTE]';
  const clientCuit = quote.client?.cuit || '[CUIT CLIENTE]';
  const clientAddress = quote.client?.direccion || '[DOMICILIO DEL CLIENTE]';

  const projectTitle = quote.projectName || 'PROVISIÓN E IMPLEMENTACIÓN DE SOLUCIÓN TECNOLÓGICA';
  const esIOTEC = quote.modalidad === 'IOTEC';
  const currencyLabel =
    quote.currency === 'ARS' ? 'Pesos Argentinos (ARS)' : 'Dólares Estadounidenses (USD)';

  const todayStr = new Date().toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const alcanceTexto = quote.scope?.trim()
    ? quote.scope.trim()
    : esIOTEC
      ? 'Provisión de equipamiento, instalación profesional, configuración lógica, puesta en marcha, capacitación operativa al personal designado y soporte técnico post-instalación.'
      : 'Suministro exclusivo de los equipos detallados en el cuadro económico.';

  const solucionTexto = quote.solution?.trim()
    ? quote.solution.trim()
    : 'Implementación integral conforme a las reglas del arte y estándares de la industria tecnológica.';

  const opcionalesTexto = quote.outOfScope?.trim()
    ? quote.outOfScope.trim()
    : 'Obra civil, canalizaciones mayores, tendido eléctrico 220V, licencias adicionales o ampliaciones futuras no detalladas expresamente en el cuadro económico serán cotizadas por separado en caso de ser requeridas.';

  const modalidadTexto = esIOTEC
    ? 'Modalidad METODOLOGÍA IOTEC: Los trabajos se coordinarán dentro de las 72 horas hábiles posteriores a la aceptación formal de la presente Carta Oferta y entrega de credenciales. Incluye instalación, configuración completa, pruebas de funcionamiento, capacitación básica y emisión de Acta de Conformidad al cierre.'
    : 'Modalidad VENTA RÁPIDA: Incluye exclusivamente el suministro de los equipos detallados. La instalación, configuración, puesta en marcha y soporte post-venta quedan a cargo del instalador o cliente contratante.';

  return {
    tituloCarta: `CARTA OFERTA — ${projectTitle.toUpperCase()}`,
    lugarFecha: `Buenos Aires, ${todayStr}`,
    introduccion: `Por medio de la presente, ${companyName} (en adelante, el "OFERENTE" o "IOTEK"), CUIT N° ${companyCuit}, con domicilio en ${companyAddress}, representada en este acto por su representante legal y técnico, se dirige a ${clientName} (CUIT N° ${clientCuit}), con domicilio en ${clientAddress} (en adelante, el "CLIENTE"), a fin de presentar la siguiente CARTA OFERTA formal para la ejecución de "${projectTitle}", de estricto acuerdo con las condiciones y estipulaciones que se detallan a continuación:`,
    condicion1Definiciones: [
      `CLIENTE: ${clientName}, CUIT N° ${clientCuit}, ubicado en ${clientAddress}, en cuyo beneficio se ejecutarán los trabajos y/o se suministrará el equipamiento.`,
      `OFERENTE / IOTEK: ${companyName}, CUIT N° ${companyCuit}, titular de la oferta y responsable del suministro y/o servicios detallados.`,
      `OBJETO / PROYECTO: ${quote.projectDescription?.trim() || projectTitle}.`,
      `DÍAS: Salvo indicación expresa en contrario, los días hábiles se computarán de lunes a viernes no feriados en CABA; los días corridos comprenderán lapsos de 24 horas consecutivas.`,
    ].join('\n'),
    condicion2Objeto: `2.1. Nuestra empresa se ofrece formalmente a ejecutar y garantizar el alcance detallado para "${projectTitle}".\n\n2.2. Solución Técnica: ${solucionTexto}\n\n2.3. Alcance Incluido: ${alcanceTexto}`,
    condicion3Opcionales: `3.1. Cualquier adicional o ampliación posterior al relevamiento inicial será evaluada conjuntamente con el CLIENTE.\n\n3.2. Fuera de Alcance / Opcionales: ${opcionalesTexto}`,
    condicion4Declaraciones: `4.1. IOTEK declara bajo juramento:\n• Contar con la capacidad técnica, jurídica, financiera y operativa suficiente para prestar los servicios y suministros comprometidos conforme a las reglas del arte.\n• Estar debidamente inscripta ante los organismos tributarios (ARCA/AFIP) y de la seguridad social.\n• Conocer los requerimientos operativos informados para el proyecto.`,
    condicion5RequisitosCliente: `5.1. Para la adecuada ejecución de los trabajos, el CLIENTE garantizará:\n• Entrega de credenciales administrativas o permisos necesarios al inicio de las tareas.\n• Libre acceso del personal técnico autorizado e identificado de IOTEK a los frentes de trabajo.\n• Provisión continua y estable de energía eléctrica 220V y conectividad de red en las zonas donde opera el equipamiento.\n• Designación de un interlocutor con facultades para coordinar tareas y suscribir reportes y actas de conformidad.`,
    condicion6PlazosModalidad: `6.1. ${modalidadTexto}\n\n6.2. Horarios de Trabajo: Las intervenciones en sitio se llevarán a cabo en días hábiles durante horarios convenidos con el CLIENTE, minimizando cualquier interferencia operativa.`,
    condicion7NotaEconomica: `7.1. Cuadro Económico de la Oferta: Todos los importes están expresados en ${currencyLabel}, discriminando el valor neto y el Impuesto al Valor Agregado (IVA) aplicable a cada ítem. Los precios están sujetos a variabilidad de stock y disponibilidad de distribuidores al momento de la confirmación.`,
    condicion8FacturacionPago: `8.1. Emisión de Facturas: Las facturas serán emitidas por ${companyName} a nombre del CLIENTE (${clientName}, CUIT N° ${clientCuit}).\n\n8.2. Forma y Plazo de Pago: 50% en concepto de anticipo al momento de la aceptación de la presente Carta Oferta y 50% contra entrega de equipos / acta de conformidad, pagaderos dentro de los quince (15) días corridos mediante transferencia bancaria.\n\n8.3. Validez de la Oferta: La presente Carta Oferta mantiene su validez vinculante por el plazo de ${validityDays} días corridos contados a partir de la fecha de su emisión.`,
    firmaCaracter: 'Representante Legal / Técnico',
  };
}
