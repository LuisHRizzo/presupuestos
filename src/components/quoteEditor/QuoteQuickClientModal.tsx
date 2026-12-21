import React, { useState } from 'react';
import { api } from '../../lib/api';
import type { Client } from '../../types';

interface QuoteQuickClientModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (client: Client) => void;
}

export function QuoteQuickClientModal({ open, onClose, onCreated }: QuoteQuickClientModalProps) {
  const [newClientName, setNewClientName] = useState('');
  const [newClientCuit, setNewClientCuit] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');

  if (!open) return null;

  const handleCreateQuickClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    const created = await api.post<Client>('/api/clients', {
      nombre: newClientName.trim(),
      cuit: newClientCuit.trim() || null,
      email: newClientEmail.trim() || null,
      telefono: newClientPhone.trim() || null,
    });
    setNewClientName('');
    setNewClientCuit('');
    setNewClientEmail('');
    setNewClientPhone('');
    onCreated(created);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <form
        onSubmit={handleCreateQuickClient}
        className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl"
      >
        <h3 className="text-lg font-bold text-[#112240]">Nuevo Cliente Rápido</h3>
        <input
          type="text"
          required
          value={newClientName}
          onChange={(e) => setNewClientName(e.target.value)}
          placeholder="Nombre / Razón Social *"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={newClientCuit}
          onChange={(e) => setNewClientCuit(e.target.value)}
          placeholder="CUIT"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="email"
          value={newClientEmail}
          onChange={(e) => setNewClientEmail(e.target.value)}
          placeholder="Email"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={newClientPhone}
          onChange={(e) => setNewClientPhone(e.target.value)}
          placeholder="Teléfono"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white"
          >
            Crear y seleccionar
          </button>
        </div>
      </form>
    </div>
  );
}
