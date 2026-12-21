import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Plus, RefreshCw, Search, Trash2, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ClientContactsModal } from '../components/clients/ClientContactsModal';
import type { Client, PaginatedResponse } from '../types';

export function ClientsPage() {
  const { isAdmin } = useAuth();
  const [syncingClientId, setSyncingClientId] = useState<number | null>(null);
  const [data, setData] = useState<PaginatedResponse<Client> | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Partial<Client> | null>(null);
  const [error, setError] = useState('');
  const [contactsClient, setContactsClient] = useState<Client | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '20',
      ...(q ? { q } : {}),
    });
    const res = await api.get<PaginatedResponse<Client>>(`/api/clients?${params.toString()}`);
    setData(res);
  }, [page, q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    try {
      if (editing.id) {
        await api.patch(`/api/clients/${editing.id}`, editing);
      } else {
        await api.post('/api/clients', editing);
      }
      setEditing(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando cliente');
    }
  };

  const handleDelete = async (c: Client) => {
    if (!window.confirm(`¿Eliminar cliente "${c.nombre}"?`)) return;
    try {
      await api.delete(`/api/clients/${c.id}`);
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Clientes</h1>
          <p className="text-sm text-slate-500">Directorio comercial y seguimiento de cuentas</p>
        </div>
        <button
          onClick={() =>
            setEditing({ nombre: '', cuit: '', direccion: '', telefono: '', email: '', notas: '' })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white hover:bg-[#008ec4]"
        >
          <Plus className="h-4 w-4" /> Nuevo Cliente
        </button>
      </div>

      <div className="relative rounded-xl border border-slate-200 bg-white p-4">
        <Search className="pointer-events-none absolute top-6.5 left-7 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Buscar por nombre, CUIT, email o teléfono..."
          className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#00a3e0]"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Nombre / Razón Social</th>
              <th className="px-4 py-3">CUIT</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3 text-center">Contactos</th>
              <th className="px-4 py-3 text-center">Oportunidades</th>
              <th className="px-4 py-3 text-center">Presupuestos</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.items.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-medium text-[#112240]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{c.nombre}</span>
                    {c.dolibarrId && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Dolibarr #{c.dolibarrId}
                      </span>
                    )}
                  </div>
                  {c.direccion && <div className="text-xs text-slate-400">{c.direccion}</div>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">{c.cuit || '-'}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div>{c.email || '-'}</div>
                  <div>{c.telefono || ''}</div>
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    type="button"
                    onClick={() => setContactsClient(c)}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700"
                  >
                    <Users className="h-3 w-3" />
                    {c._count?.contacts ?? c.contacts?.length ?? 0}
                  </button>
                </td>
                <td className="px-4 py-3 text-center">
                  <Link
                    to={`/pipeline?clientId=${c.id}`}
                    className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    {c._count?.opportunities ?? 0}
                  </Link>
                </td>
                <td className="px-4 py-3 text-center font-semibold text-slate-700">
                  {c._count?.quotes ?? 0}
                </td>
                <td className="px-4 py-3 text-right">
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={syncingClientId === c.id}
                      onClick={async () => {
                        setSyncingClientId(c.id);
                        setError('');
                        try {
                          await api.post(`/api/dolibarr/clients/${c.id}/push`, {});
                          await load();
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Error sincronizando con Dolibarr',
                          );
                        } finally {
                          setSyncingClientId(null);
                        }
                      }}
                      title="Sincronizar cliente y contactos con Dolibarr"
                      className="rounded p-1.5 text-slate-500 hover:bg-sky-50 hover:text-[#29A8DC] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${syncingClientId === c.id ? 'animate-spin' : ''}`}
                      />
                    </button>
                  )}
                  <button
                    onClick={() => setEditing(c)}
                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(c)}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#112240]">
              {editing.id ? 'Editar Cliente' : 'Nuevo Cliente'}
            </h3>
            {error && <div className="text-xs text-rose-600">{error}</div>}
            <input
              type="text"
              required
              value={editing.nombre || ''}
              onChange={(e) => setEditing({ ...editing, nombre: e.target.value })}
              placeholder="Nombre / Razón Social *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={editing.cuit || ''}
              onChange={(e) => setEditing({ ...editing, cuit: e.target.value })}
              placeholder="CUIT"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={editing.direccion || ''}
              onChange={(e) => setEditing({ ...editing, direccion: e.target.value })}
              placeholder="Dirección"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editing.telefono || ''}
                onChange={(e) => setEditing({ ...editing, telefono: e.target.value })}
                placeholder="Teléfono"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={editing.email || ''}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                placeholder="Email"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={editing.notas || ''}
              onChange={(e) => setEditing({ ...editing, notas: e.target.value })}
              placeholder="Notas internas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      <ClientContactsModal
        client={contactsClient}
        onClose={() => setContactsClient(null)}
        onUpdated={async (fresh) => {
          setContactsClient(fresh);
          await load();
        }}
      />
    </div>
  );
}
