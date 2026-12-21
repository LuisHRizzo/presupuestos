import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Search, UserPlus } from 'lucide-react';
import { api } from '../../lib/api';
import type { Client } from '../../types';

interface NewDealClientStepProps {
  clients: Client[];
  clientId: number | '';
  contactId: number | '';
  selectedClient: Client | null;
  onSelectClient: (id: number) => void;
  onSelectContact: (id: number | '') => void;
  onClientCreated: (created: Client) => void;
  onError: (msg: string) => void;
  onNext: () => void;
}

export function NewDealClientStep({
  clients,
  clientId,
  contactId,
  selectedClient,
  onSelectClient,
  onSelectContact,
  onClientCreated,
  onError,
  onNext,
}: NewDealClientStepProps) {
  const [clientSearch, setClientSearch] = useState('');
  const [creatingClient, setCreatingClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients.slice(0, 8);
    return clients.filter((c) => c.nombre.toLowerCase().includes(q)).slice(0, 10);
  }, [clients, clientSearch]);

  const handleQuickCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    onError('');
    try {
      const created = await api.post<Client>('/api/clients', {
        nombre: newClientName.trim(),
        telefono: newClientPhone.trim() || null,
        email: newClientEmail.trim() || null,
      });
      onClientCreated(created);
      setCreatingClient(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientEmail('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error creando cliente');
    }
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#112240]">1. ¿Para qué cliente es?</h3>
        <button
          type="button"
          onClick={() => setCreatingClient(!creatingClient)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#29A8DC] hover:underline"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {creatingClient ? 'Elegir existente' : 'Cliente nuevo'}
        </button>
      </div>

      {creatingClient ? (
        <form onSubmit={handleQuickCreateClient} className="space-y-3 rounded-xl bg-slate-50 p-3">
          <input
            required
            type="text"
            value={newClientName}
            onChange={(e) => setNewClientName(e.target.value)}
            placeholder="Nombre o Razón Social *"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={newClientPhone}
              onChange={(e) => setNewClientPhone(e.target.value)}
              placeholder="Teléfono / WhatsApp"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
            <input
              type="email"
              value={newClientEmail}
              onChange={(e) => setNewClientEmail(e.target.value)}
              placeholder="Email"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#112240] py-2 text-xs font-semibold text-white hover:bg-[#1a3461]"
          >
            Crear y seleccionar cliente
          </button>
        </form>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Buscar cliente por nombre..."
              className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm"
            />
          </div>
          <div className="max-h-44 space-y-1.5 overflow-y-auto">
            {filteredClients.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectClient(c.id)}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition ${
                  clientId === c.id
                    ? 'border-[#29A8DC] bg-sky-50 font-semibold text-[#112240]'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{c.nombre}</span>
                {clientId === c.id && <Check className="h-4 w-4 text-[#29A8DC]" />}
              </button>
            ))}
          </div>

          {selectedClient && (selectedClient.contacts || []).length > 0 && (
            <select
              value={contactId}
              onChange={(e) => onSelectContact(e.target.value ? Number(e.target.value) : '')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Contacto opcional...</option>
              {selectedClient.contacts?.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.nombre} {ct.cargo ? `(${ct.cargo})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="button"
          disabled={!clientId}
          onClick={onNext}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-40"
        >
          Siguiente
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
