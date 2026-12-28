import React, { useCallback, useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Supplier, User } from '../types';
import { SettingsGeneralTab } from '../components/settings/SettingsGeneralTab';
import { SettingsSuppliersTab } from '../components/settings/SettingsSuppliersTab';
import { SettingsUsersTab } from '../components/settings/SettingsUsersTab';
import { SettingsDolibarrTab } from '../components/settings/SettingsDolibarrTab';
import { SettingsUpdatesTab } from '../components/settings/SettingsUpdatesTab';

export function SettingsPage() {
  const { config, isAdmin, refreshConfig } = useAuth();
  const [tab, setTab] = useState<'general' | 'suppliers' | 'users' | 'dolibarr' | 'updates'>(
    'general',
  );
  const [activeSupplierCount, setActiveSupplierCount] = useState(0);
  const [userCount, setUserCount] = useState(0);

  const loadCounts = useCallback(async () => {
    const suppliersRes = await api.get<Supplier[]>('/api/suppliers?includeInactive=true');
    setActiveSupplierCount(suppliersRes.filter((s) => s.activo).length);
    if (isAdmin) {
      const usersRes = await api.get<User[]>('/api/users');
      setUserCount(usersRes.length);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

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
            tab === 'general'
              ? 'border-[#00a3e0] text-[#112240]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Parámetros Generales
        </button>
        <button
          onClick={() => setTab('suppliers')}
          className={`border-b-2 px-4 py-2 text-sm font-semibold ${
            tab === 'suppliers'
              ? 'border-[#00a3e0] text-[#112240]'
              : 'border-transparent text-slate-500'
          }`}
        >
          Proveedores ({activeSupplierCount})
        </button>
        {isAdmin && (
          <button
            onClick={() => setTab('users')}
            className={`border-b-2 px-4 py-2 text-sm font-semibold ${
              tab === 'users'
                ? 'border-[#00a3e0] text-[#112240]'
                : 'border-transparent text-slate-500'
            }`}
          >
            Usuarios ({userCount})
          </button>
        )}
        {isAdmin && (
          <button
            onClick={() => setTab('dolibarr')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-semibold ${
              tab === 'dolibarr'
                ? 'border-[#00a3e0] text-[#112240]'
                : 'border-transparent text-slate-500'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Dolibarr CRM
          </button>
        )}
        {isAdmin && (
          <button
            onClick={() => setTab('updates')}
            className={`border-b-2 px-4 py-2 text-sm font-semibold ${
              tab === 'updates'
                ? 'border-[#00a3e0] text-[#112240]'
                : 'border-transparent text-slate-500'
            }`}
          >
            Actualizaciones
          </button>
        )}
      </div>

      {tab === 'general' && (
        <SettingsGeneralTab config={config} isAdmin={isAdmin} refreshConfig={refreshConfig} />
      )}
      {tab === 'suppliers' && <SettingsSuppliersTab onActiveCountChange={setActiveSupplierCount} />}
      {tab === 'users' && isAdmin && <SettingsUsersTab onCountChange={setUserCount} />}
      {tab === 'dolibarr' && isAdmin && (
        <SettingsDolibarrTab
          config={config}
          refreshConfig={refreshConfig}
          onSuppliersSynced={loadCounts}
        />
      )}
      {tab === 'updates' && isAdmin && <SettingsUpdatesTab />}
    </div>
  );
}
