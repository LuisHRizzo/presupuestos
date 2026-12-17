import React, { useEffect, useState } from 'react';
import { Edit3, Plus, Save, Trash2, UserCheck } from 'lucide-react';
import { api } from '../lib/api';
import { ROLE_META } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { Role, Supplier, SystemConfig, User } from '../types';

export function SettingsPage() {
  const { config, isAdmin, refreshConfig } = useAuth();
  const [tab, setTab] = useState<'general' | 'suppliers' | 'users'>('general');

  // Config form
  const [referenceMarkupPct, setReferenceMarkupPct] = useState(config?.referenceMarkupPct ?? 30);
  const [defaultUsdRate, setDefaultUsdRate] = useState(config?.defaultUsdRate ?? 1200);
  const [companyName, setCompanyName] = useState(config?.companyName ?? 'IOTEK SOLUCIONES S.A.');
  const [companyTagline, setCompanyTagline] = useState(config?.companyTagline ?? '');
  const [companyCuit, setCompanyCuit] = useState(config?.companyCuit ?? '30-71830403-9');
  const [companyAddress, setCompanyAddress] = useState(config?.companyAddress ?? '');
  const [quoteValidityDays, setQuoteValidityDays] = useState(config?.quoteValidityDays ?? 30);
  const [priceStaleDays, setPriceStaleDays] = useState(config?.priceStaleDays ?? 60);
  const [offerLetterSystemPrompt, setOfferLetterSystemPrompt] = useState(
    config?.offerLetterSystemPrompt ?? config?.defaultOfferLetterPrompt ?? ''
  );
  const [savedMsg, setSavedMsg] = useState('');

  // Suppliers
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierModal, setSupplierModal] = useState<Partial<Supplier> | null>(null);
  const [supplierError, setSupplierError] = useState('');

  // Users
  const [users, setUsers] = useState<User[]>([]);
  const [userModal, setUserModal] = useState<{
    id?: number;
    nombre: string;
    email: string;
    password: string;
    role: Role;
    defaultMarkupPct: number;
    activo: boolean;
  } | null>(null);
  const [userError, setUserError] = useState('');

  useEffect(() => {
    if (config) {
      setReferenceMarkupPct(config.referenceMarkupPct ?? 30);
      setDefaultUsdRate(config.defaultUsdRate);
      setCompanyName(config.companyName);
      setCompanyTagline(config.companyTagline);
      setCompanyCuit(config.companyCuit ?? '30-71830403-9');
      setCompanyAddress(config.companyAddress ?? '');
      setQuoteValidityDays(config.quoteValidityDays);
      setPriceStaleDays(config.priceStaleDays ?? 60);
      setOfferLetterSystemPrompt(
        config.offerLetterSystemPrompt ?? config.defaultOfferLetterPrompt ?? ''
      );
    }
  }, [config]);

  const loadSuppliers = async () => {
    const res = await api.get<Supplier[]>('/api/suppliers?includeInactive=true');
    setSuppliers(res);
  };

  useEffect(() => {
    loadSuppliers();
  }, []);

  const loadUsers = async () => {
    if (!isAdmin) return;
    const res = await api.get<User[]>('/api/users');
    setUsers(res);
  };

  useEffect(() => {
    loadUsers();
  }, [isAdmin]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put<SystemConfig>('/api/config', {
      referenceMarkupPct,
      defaultUsdRate,
      companyName,
      companyTagline,
      companyCuit,
      companyAddress,
      quoteValidityDays,
      priceStaleDays,
      ...(isAdmin ? { offerLetterSystemPrompt: offerLetterSystemPrompt.trim() || null } : {}),
    });
    await refreshConfig();
    setSavedMsg('Configuración actualizada correctamente.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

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

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierModal) return;
    setSupplierError('');
    try {
      if (supplierModal.id) {
        await api.patch(`/api/suppliers/${supplierModal.id}`, supplierModal);
      } else {
        await api.post('/api/suppliers', supplierModal);
      }
      setSupplierModal(null);
      loadSuppliers();
    } catch (err) {
      setSupplierError(err instanceof Error ? err.message : 'Error guardando proveedor');
    }
  };

  const handleDeleteSupplier = async (s: Supplier) => {
    if (!window.confirm(`¿Desactivar proveedor "${s.nombre}"?`)) return;
    await api.delete(`/api/suppliers/${s.id}`);
    loadSuppliers();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#112240]">Configuración del Sistema</h1>
        <p className="text-sm text-slate-500">
          Parámetros globales de márgenes, moneda y gestión de usuarios.
        </p>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('general')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold ${
            tab === 'general' ? 'border-[#00a3e0] text-[#112240]' : 'border-transparent text-slate-500'
          }`}
        >
          Parámetros Generales
        </button>
        <button
          onClick={() => setTab('suppliers')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold ${
            tab === 'suppliers' ? 'border-[#00a3e0] text-[#112240]' : 'border-transparent text-slate-500'
          }`}
        >
          Proveedores ({suppliers.filter(s => s.activo).length})
        </button>
        {isAdmin && (
          <button
            onClick={() => setTab('users')}
            className={`border-b-2 px-4 py-2 text-sm font-semibold ${
              tab === 'users' ? 'border-[#00a3e0] text-[#112240]' : 'border-transparent text-slate-500'
            }`}
          >
            Usuarios ({users.length})
          </button>
        )}
      </div>

      {tab === 'general' && (
        <form
          onSubmit={handleSaveConfig}
          className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          {savedMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {savedMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Recargo Temporal de Referencia (%) — Oculto al Instalador
              </label>
              <input
                type="number"
                min="0"
                max="300"
                step="0.5"
                value={referenceMarkupPct}
                onChange={e => setReferenceMarkupPct(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-purple-800"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Se suma sobre el costo base para generar el precio de referencia que ven los vendedores.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Tipo de cambio USD default (ARS)
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={defaultUsdRate}
                onChange={e => setDefaultUsdRate(parseFloat(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nombre de Empresa
              </label>
              <input
                type="text"
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Validez de presupuestos (días)
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={quoteValidityDays}
                onChange={e => setQuoteValidityDays(parseInt(e.target.value, 10) || 30)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Alerta de precio desactualizado (días)
              </label>
              <input
                type="number"
                min="1"
                max="3650"
                value={priceStaleDays}
                onChange={e => setPriceStaleDays(parseInt(e.target.value, 10) || 60)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Por defecto 60 días (2 meses). Marca productos con precio antiguo.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Bajada / Tagline comercial
            </label>
            <input
              type="text"
              value={companyTagline}
              onChange={e => setCompanyTagline(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">CUIT Empresa</label>
              <input
                type="text"
                value={companyCuit}
                onChange={e => setCompanyCuit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Domicilio Legal</label>
              <input
                type="text"
                value={companyAddress}
                onChange={e => setCompanyAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-[#0C3A5E]">
                    Prompt Maestro de Carta de Oferta (Reglas ocultas para la IA)
                  </label>
                  <p className="text-[11px] text-slate-400">
                    Define el criterio técnico, estructura y auditoría que sigue la IA al redactar cada Carta de Oferta.
                  </p>
                </div>
                {config?.defaultOfferLetterPrompt && (
                  <button
                    type="button"
                    onClick={() => setOfferLetterSystemPrompt(config.defaultOfferLetterPrompt || '')}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Restaurar prompt por defecto
                  </button>
                )}
              </div>
              <textarea
                rows={12}
                value={offerLetterSystemPrompt}
                onChange={e => setOfferLetterSystemPrompt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#29A8DC]"
              />
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#112240] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a335d]"
          >
            <Save className="h-4 w-4" /> Guardar Configuración
          </button>
        </form>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() =>
                setSupplierModal({ nombre: '', contacto: '', telefono: '', email: '', notas: '', activo: true })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Nuevo Proveedor
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Proveedor</th>
                  <th className="px-4 py-3">Contacto</th>
                  <th className="px-4 py-3 text-center">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map(s => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold text-[#071A2B]">{s.nombre}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{s.contacto || '-'}</div>
                      <div>{s.email || s.telefono || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          s.activo ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {s.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSupplierModal(s)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      {s.activo && (
                        <button
                          onClick={() => handleDeleteSupplier(s)}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {supplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveSupplier} className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#071A2B]">
              {supplierModal.id ? 'Editar Proveedor' : 'Nuevo Proveedor'}
            </h3>
            {supplierError && <div className="text-xs text-rose-600">{supplierError}</div>}
            <input
              type="text"
              required
              value={supplierModal.nombre || ''}
              onChange={e => setSupplierModal({ ...supplierModal, nombre: e.target.value })}
              placeholder="Nombre del Proveedor *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={supplierModal.contacto || ''}
              onChange={e => setSupplierModal({ ...supplierModal, contacto: e.target.value })}
              placeholder="Persona de contacto"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={supplierModal.telefono || ''}
                onChange={e => setSupplierModal({ ...supplierModal, telefono: e.target.value })}
                placeholder="Teléfono"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={supplierModal.email || ''}
                onChange={e => setSupplierModal({ ...supplierModal, email: e.target.value })}
                placeholder="Email"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={supplierModal.notas || ''}
              onChange={e => setSupplierModal({ ...supplierModal, notas: e.target.value })}
              placeholder="Notas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSupplierModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white">
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === 'users' && isAdmin && (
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
                  <th className="px-4 py-3 text-center">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map(u => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#112240]">{u.nombre}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${ROLE_META[u.role].badgeClass}`}>
                        {ROLE_META[u.role].label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs font-semibold">
                      {u.defaultMarkupPct}%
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
        </div>
      )}

      {userModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveUser} className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#112240]">
              {userModal.id ? 'Editar Usuario' : 'Crear Usuario'}
            </h3>
            {userError && <div className="text-xs text-rose-600">{userError}</div>}
            <input
              type="text"
              required
              value={userModal.nombre}
              onChange={e => setUserModal({ ...userModal, nombre: e.target.value })}
              placeholder="Nombre completo *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              disabled={Boolean(userModal.id)}
              value={userModal.email}
              onChange={e => setUserModal({ ...userModal, email: e.target.value })}
              placeholder="Email *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
            <input
              type="password"
              required={!userModal.id}
              value={userModal.password}
              onChange={e => setUserModal({ ...userModal, password: e.target.value })}
              placeholder={userModal.id ? 'Nueva contraseña (dejar vacío para mantener)' : 'Contraseña *'}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={userModal.role}
                onChange={e => setUserModal({ ...userModal, role: e.target.value as Role })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="ADMIN">ADMIN</option>
                <option value="PM">PM</option>
                <option value="INSTALADOR">INSTALADOR</option>
              </select>
              <input
                type="number"
                min="0"
                max="300"
                value={userModal.defaultMarkupPct}
                onChange={e =>
                  setUserModal({ ...userModal, defaultMarkupPct: parseFloat(e.target.value) || 0 })
                }
                placeholder="Markup default %"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {userModal.id && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={userModal.activo}
                  onChange={e => setUserModal({ ...userModal, activo: e.target.checked })}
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
              <button type="submit" className="rounded-lg bg-[#00a3e0] px-4 py-2 text-sm font-semibold text-white">
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
