import React, { useCallback, useEffect, useState } from 'react';
import { Plus, UserCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { ROLE_META } from '../../lib/format';
import type { Role, User } from '../../types';

interface UserModalState {
  id?: number;
  nombre: string;
  email: string;
  password: string;
  role: Role;
  defaultMarkupPct: number;
  commissionPct: number;
  commissionOnAllProjects: boolean;
  activo: boolean;
}

interface SettingsUsersTabProps {
  onCountChange?: (count: number) => void;
}

export function SettingsUsersTab({ onCountChange }: SettingsUsersTabProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [userModal, setUserModal] = useState<UserModalState | null>(null);
  const [userError, setUserError] = useState('');

  const loadUsers = useCallback(async () => {
    const res = await api.get<User[]>('/api/users');
    setUsers(res);
    onCountChange?.(res.length);
  }, [onCountChange]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userModal) return;
    setUserError('');
    try {
      if (userModal.id) {
        const payload: Record<string, unknown> = {
          nombre: userModal.nombre,
          role: userModal.role,
          defaultMarkupPct: userModal.defaultMarkupPct,
          commissionPct: userModal.commissionPct,
          commissionOnAllProjects: userModal.commissionOnAllProjects,
          activo: userModal.activo,
        };
        if (userModal.password) payload.password = userModal.password;
        await api.patch(`/api/users/${userModal.id}`, payload);
      } else {
        await api.post('/api/users', userModal);
      }
      setUserModal(null);
      loadUsers();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Error guardando usuario');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() =>
            setUserModal({
              nombre: '',
              email: '',
              password: '',
              role: 'INSTALADOR',
              defaultMarkupPct: 20,
              commissionPct: 0,
              commissionOnAllProjects: false,
              activo: true,
            })
          }
          className="inline-flex items-center gap-2 rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Nuevo Usuario
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Usuario</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3 text-center">Markup Default</th>
              <th className="px-4 py-3 text-center">Comisión</th>
              <th className="px-4 py-3 text-center">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#112240]">{u.nombre}</div>
                  <div className="text-xs text-slate-500">{u.email}</div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_META[u.role].badgeClass}`}
                  >
                    {ROLE_META[u.role].label}
                  </span>
                </td>
                <td className="px-4 py-3 text-center text-xs font-semibold">
                  {u.defaultMarkupPct}%
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="text-xs font-semibold text-[#112240]">
                    {u.commissionPct ?? 0}%
                  </span>
                  {u.commissionOnAllProjects && (
                    <div className="mt-0.5">
                      <span className="inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-[#29A8DC]">
                        Todos los proy.
                      </span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                      u.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {u.activo ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() =>
                      setUserModal({
                        id: u.id,
                        nombre: u.nombre,
                        email: u.email,
                        password: '',
                        role: u.role,
                        defaultMarkupPct: u.defaultMarkupPct,
                        commissionPct: u.commissionPct ?? 0,
                        commissionOnAllProjects: Boolean(u.commissionOnAllProjects),
                        activo: u.activo,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                  >
                    <UserCheck className="h-3.5 w-3.5" /> Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {userModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveUser}
            className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-[#112240]">
              {userModal.id ? 'Editar Usuario' : 'Crear Usuario'}
            </h3>
            {userError && <div className="text-xs text-rose-600">{userError}</div>}
            <input
              type="text"
              required
              value={userModal.nombre}
              onChange={(e) => setUserModal({ ...userModal, nombre: e.target.value })}
              placeholder="Nombre completo *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              disabled={Boolean(userModal.id)}
              value={userModal.email}
              onChange={(e) => setUserModal({ ...userModal, email: e.target.value })}
              placeholder="Email *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
            <input
              type="password"
              required={!userModal.id}
              value={userModal.password}
              onChange={(e) => setUserModal({ ...userModal, password: e.target.value })}
              placeholder={
                userModal.id ? 'Nueva contraseña (dejar vacío para mantener)' : 'Contraseña *'
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Rol</label>
                <select
                  value={userModal.role}
                  onChange={(e) => setUserModal({ ...userModal, role: e.target.value as Role })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="PM">PM</option>
                  <option value="INSTALADOR">INSTALADOR</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Markup default (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="300"
                  step="0.5"
                  value={userModal.defaultMarkupPct}
                  onChange={(e) =>
                    setUserModal({
                      ...userModal,
                      defaultMarkupPct: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Comisión del usuario (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={userModal.commissionPct}
                  onChange={(e) =>
                    setUserModal({
                      ...userModal,
                      commissionPct: Math.max(0, parseFloat(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-[#112240]"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Desde 0%. Se calcula sobre el total del valor de referencia antes del markup de
                  Iotek.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={userModal.commissionOnAllProjects}
                  onChange={(e) =>
                    setUserModal({ ...userModal, commissionOnAllProjects: e.target.checked })
                  }
                />
                Comisiona por defecto en todos los proyectos (ej. Encargado de Ventas)
              </label>
            </div>
            {userModal.id && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={userModal.activo}
                  onChange={(e) => setUserModal({ ...userModal, activo: e.target.checked })}
                />
                Usuario activo
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUserModal(null)}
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
    </div>
  );
}
