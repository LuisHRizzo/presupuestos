import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { Client, Kit, PaginatedResponse, ServiceItem } from '../../types';

export interface QuoteOwnerOption {
  id: number;
  nombre: string;
  email: string;
  role: string;
}

export function useQuoteCatalogs(isPrivileged: boolean) {
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [kits, setKits] = useState<Kit[]>([]);
  const [knownProviders, setKnownProviders] = useState<string[]>([]);
  const [owners, setOwners] = useState<QuoteOwnerOption[]>([]);

  useEffect(() => {
    const loadAux = async () => {
      const [clientsRes, srvRes, kitsRes, prodMeta, ownersRes] = await Promise.allSettled([
        api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
        api.get<ServiceItem[]>('/api/services'),
        api.get<Kit[]>('/api/kits'),
        api.get<{ filters: { proveedores: string[] } }>('/api/products?pageSize=1'),
        isPrivileged
          ? api.get<QuoteOwnerOption[]>('/api/opportunities/owners')
          : Promise.resolve([]),
      ]);
      if (clientsRes.status === 'fulfilled') setClients(clientsRes.value.items);
      if (srvRes.status === 'fulfilled') setServices(srvRes.value);
      if (kitsRes.status === 'fulfilled') setKits(kitsRes.value);
      if (prodMeta.status === 'fulfilled') {
        setKnownProviders(prodMeta.value.filters?.proveedores || []);
      }
      if (ownersRes.status === 'fulfilled') setOwners(ownersRes.value);
    };
    loadAux();
  }, [isPrivileged]);

  return { clients, setClients, services, kits, knownProviders, setKnownProviders, owners };
}
