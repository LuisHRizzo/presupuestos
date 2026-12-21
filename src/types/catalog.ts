export interface Supplier {
  id: number;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  activo: boolean;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: number;
  codigo: string;
  descripcion: string;
  marca: string | null;
  categoria: string | null;
  proveedor: string | null;
  iva: number;
  stockTotal: number;
  activo: boolean;
  precioReferenciaUsd: number;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  priceUpdatedAt?: string | null;
  priceAgeDays?: number;
  isPriceStale?: boolean;
  costoBaseUsd?: number; // Solo ADMIN / PM
  precioGremio?: number | null;
  precioPmp?: number | null;
  updatedAt?: string;
}

export interface ServiceItem {
  id: number;
  codigo: string;
  descripcion: string;
  tipo: string;
  iva: number;
  unidad: string;
  activo: boolean;
  precioReferenciaUsd: number;
  dolibarrId?: number | null;
  dolibarrSyncedAt?: string | null;
  priceUpdatedAt?: string | null;
  priceAgeDays?: number;
  isPriceStale?: boolean;
  costoBaseUsd?: number; // Solo ADMIN / PM
  updatedAt?: string;
}

export interface KitItem {
  id: number;
  kitId: number;
  productId: number | null;
  serviceId: number | null;
  cantidad: number;
  product: Product | null;
  service: ServiceItem | null;
}

export interface Kit {
  id: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  items: KitItem[];
  totalReferenciaUsd: number;
  totalCostoUsd?: number; // Solo ADMIN / PM
}
