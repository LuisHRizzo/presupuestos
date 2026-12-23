import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { Client, Kit, PaginatedResponse, ServiceItem } from '../../types';

export function useQuoteCatalogs() {
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [kits, setKits] = useState<Kit[]>([]);
  const [knownProviders, setKnownProviders] = useState<string[]>([]);

  useEffect(() => {
    const loadAux = async () => {
      const [clientsRes, srvRes, kitsRes, prodMeta] = await Promise.allSettled([
        api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
        api.get<ServiceItem[]>('/api/services'),
        api.get<Kit[]>('/api/kits'),
        api.get<{ filters: { proveedores: string[] } }>('/api/products?pageSize=1'),
      ]);
      if (clientsRes.status === 'fulfilled') setClients(clientsRes.value.items);
      if (srvRes.status === 'fulfilled') setServices(srvRes.value);
      if (kitsRes.status === 'fulfilled') setKits(kitsRes.value);
      if (prodMeta.status === 'fulfilled') {
        setKnownProviders(prodMeta.value.filters?.proveedores || []);
      }
    };
    loadAux();
  }, []);

  return { clients, setClients, services, kits, knownProviders, setKnownProviders };
}
