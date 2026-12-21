import React, { useEffect, useState } from 'react';
import { Edit3, Star, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { Client, Contact } from '../../types';

interface ClientContactsModalProps {
  client: Client | null;
  onClose: () => void;
  onUpdated: (fresh: Client) => Promise<void>;
}

const EMPTY_CONTACT = {
  nombre: '',
  cargo: '',
  telefono: '',
  email: '',
  esPrincipal: false,
};

export function ClientContactsModal({ client, onClose, onUpdated }: ClientContactsModalProps) {
  const [contactForm, setContactForm] = useState<{
    id?: number;
    nombre: string;
    cargo: string;
    telefono: string;
    email: string;
    esPrincipal: boolean;
  }>(EMPTY_CONTACT);
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState('');

  useEffect(() => {
    setContactForm(EMPTY_CONTACT);
    setContactError('');
  }, [client?.id]);

  if (!client) return null;

  const refresh = async () => {
    const fresh = await api.get<Client>(`/api/clients/${client.id}`);
    await onUpdated(fresh);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    setContactError('');
    try {
      const payload = {
        nombre: contactForm.nombre.trim(),
        cargo: contactForm.cargo.trim() || null,
        telefono: contactForm.telefono.trim() || null,
        email: contactForm.email.trim() || null,
        esPrincipal: contactForm.esPrincipal,
      };
      if (contactForm.id) {
        await api.patch(`/api/clients/${client.id}/contacts/${contactForm.id}`, payload);
      } else {
        await api.post(`/api/clients/${client.id}/contacts`, payload);
      }
      setContactForm(EMPTY_CONTACT);
      await refresh();
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Error guardando contacto');
    } finally {
      setSavingContact(false);
    }
  };

  const handleSetPrimaryContact = async (ct: Contact) => {
    await api.patch(`/api/clients/${client.id}/contacts/${ct.id}`, { esPrincipal: true });
    await refresh();
  };

  const handleDeleteContact = async (ct: Contact) => {
    if (!window.confirm(`¿Eliminar contacto "${ct.nombre}"?`)) return;
    await api.delete(`/api/clients/${client.id}/contacts/${ct.id}`);
    await refresh();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-lg font-bold text-[#112240]">Contactos de {client.nombre}</h3>
            <p className="text-xs text-slate-500">
              Personas de compras, obra, sistemas o administración
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSaveContact}
          className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
        >
          <div className="text-xs font-semibold text-[#112240]">
            {contactForm.id ? 'Editar contacto' : 'Agregar contacto'}
          </div>
          {contactError && <div className="text-xs text-rose-600">{contactError}</div>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              required
              value={contactForm.nombre}
              onChange={(e) => setContactForm({ ...contactForm, nombre: e.target.value })}
              placeholder="Nombre y apellido *"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              value={contactForm.cargo}
              onChange={(e) => setContactForm({ ...contactForm, cargo: e.target.value })}
              placeholder="Cargo / Área (ej: Compras)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              value={contactForm.telefono}
              onChange={(e) => setContactForm({ ...contactForm, telefono: e.target.value })}
              placeholder="Teléfono / WhatsApp"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
            <input
              type="email"
              value={contactForm.email}
              onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
              placeholder="Email"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={contactForm.esPrincipal}
                onChange={(e) => setContactForm({ ...contactForm, esPrincipal: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#00a3e0]"
              />
              Contacto principal
            </label>
            <div className="flex gap-2">
              {contactForm.id && (
                <button
                  type="button"
                  onClick={() => setContactForm(EMPTY_CONTACT)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  Cancelar edición
                </button>
              )}
              <button
                type="submit"
                disabled={savingContact}
                className="rounded-lg bg-[#00a3e0] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#008ec4] disabled:opacity-50"
              >
                {savingContact ? 'Guardando...' : contactForm.id ? 'Actualizar' : 'Agregar'}
              </button>
            </div>
          </div>
        </form>

        <div className="mt-4 space-y-2">
          {(client.contacts || []).length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
              Este cliente aún no tiene contactos cargados.
            </div>
          ) : (
            (client.contacts || []).map((ct) => (
              <div
                key={ct.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#112240]">{ct.nombre}</span>
                    {ct.cargo && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                        {ct.cargo}
                      </span>
                    )}
                    {ct.esPrincipal && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                        Principal
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    {[ct.telefono, ct.email].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {!ct.esPrincipal && (
                    <button
                      type="button"
                      onClick={() => handleSetPrimaryContact(ct)}
                      title="Marcar como principal"
                      className="rounded p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setContactForm({
                        id: ct.id,
                        nombre: ct.nombre,
                        cargo: ct.cargo || '',
                        telefono: ct.telefono || '',
                        email: ct.email || '',
                        esPrincipal: ct.esPrincipal,
                      })
                    }
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteContact(ct)}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
