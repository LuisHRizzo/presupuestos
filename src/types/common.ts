export type Role = 'ADMIN' | 'PM' | 'INSTALADOR';
export type QuoteStatus = 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
export type QuoteDocumentType = 'PRESUPUESTO' | 'CARTA_OFERTA';
export type SaleMode = 'IOTEC' | 'VENTA_RAPIDA';
export type Currency = 'USD' | 'ARS';
export type QuoteItemType = 'PRODUCT' | 'SERVICE' | 'EXTRA';
export type OpportunityStage =
  'LEAD' | 'RELEVAMIENTO' | 'COTIZACION' | 'NEGOCIACION' | 'GANADA' | 'PERDIDA';
export type ActivityType = 'LLAMADA' | 'WHATSAPP' | 'VISITA_TECNICA' | 'REUNION' | 'EMAIL' | 'NOTA';
export type ProjectStatus =
  | 'PLANIFICACION'
  | 'COMPRAS_ACOPIO'
  | 'EN_OBRA'
  | 'PUESTA_EN_MARCHA'
  | 'ENTREGADO'
  | 'EN_GARANTIA'
  | 'PAUSADO';
export type TaskStatus = 'PENDIENTE' | 'EN_PROGRESO' | 'BLOQUEADA' | 'COMPLETADA';
export type TaskPriority = 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';
export type MaterialStatus = 'PENDIENTE' | 'PEDIDO' | 'EN_DEPOSITO' | 'EN_OBRA' | 'ENTREGADO';
export type InvoiceDirection = 'EMITIDA' | 'RECIBIDA';
export type InvoiceType = 'FACTURA_A' | 'FACTURA_B' | 'FACTURA_C' | 'NOTA_CREDITO' | 'NOTA_DEBITO';
export type InvoiceStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADA' | 'VENCIDA' | 'ANULADA';
export type ExpenseCategory =
  | 'VIATICOS'
  | 'FLETE'
  | 'MANO_OBRA'
  | 'MATERIALES_MENORES'
  | 'PEAJES'
  | 'PROVEEDOR'
  | 'COMISIONES'
  | 'OTRO';
export type SubscriptionFrequency = 'MENSUAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';
export type SubscriptionAdjustment = 'NONE' | 'USD_TC' | 'IPC_PCT';
export type SubscriptionPeriodStatus = 'PENDIENTE' | 'FACTURADO' | 'COBRADO';
export type CommissionStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADA';

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
