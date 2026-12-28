import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, RefreshCw, Save, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import { DolibarrUsersSyncSection } from './DolibarrUsersSyncSection';
import type { SystemConfig } from '../../types';

interface SettingsDolibarrTabProps {
  config: SystemConfig | null;
  refreshConfig: () => Promise<void>;
  onSuppliersSynced?: () => void;
}

export function SettingsDolibarrTab({
  config,
  refreshConfig,
  onSuppliersSynced,
}: SettingsDolibarrTabProps) {
  const [dolibarrUrl, setDolibarrUrl] = useState(
    config?.dolibarrUrl ?? 'https://crm.iotek.com.ar/api/index.php',
  );
  const [dolibarrApiKey, setDolibarrApiKey] = useState('');
  const [dolibarrBusy, setDolibarrBusy] = useState(false);
  const [dolibarrMsg, setDolibarrMsg] = useState('');
  const [dolibarrErr, setDolibarrErr] = useState('');

  useEffect(() => {
    if (config?.dolibarrUrl) setDolibarrUrl(config.dolibarrUrl);
  }, [config]);

  const runAction = async (fn: () => Promise<string>, fallbackErr: string) => {
    setDolibarrBusy(true);
    setDolibarrMsg('');
    setDolibarrErr('');
    try {
      const msg = await fn();
      setDolibarrMsg(msg);
    } catch (err) {
      setDolibarrErr(err instanceof Error ? err.message : fallbackErr);
    } finally {
      setDolibarrBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-bold text-[#112240]">Integración CRM Dolibarr (Iotek)</h2>
          <p className="text-xs text-slate-500">
            Conectá la API REST de Dolibarr para sincronizar clientes y contactos.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            config?.dolibarrConfigured
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-amber-50 text-amber-700'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {config?.dolibarrConfigured ? 'API Key Configurada' : 'Sin Configurar'}
        </span>
      </div>

      {dolibarrMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {dolibarrMsg}
        </div>
      )}
      {dolibarrErr && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {dolibarrErr}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            URL Base API REST Dolibarr
          </label>
          <input
            type="url"
            value={dolibarrUrl}
            onChange={(e) => setDolibarrUrl(e.target.value)}
            placeholder="https://crm.iotek.com.ar/api/index.php"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Clave API (DOLAPIKEY)
          </label>
          <input
            type="password"
            value={dolibarrApiKey}
            onChange={(e) => setDolibarrApiKey(e.target.value)}
            placeholder={
              config?.dolibarrConfigured
                ? '•••••••••••••••• (dejar vacío para mantener la actual)'
                : 'Pegá aquí el token generado en Dolibarr'
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={dolibarrBusy}
          onClick={() =>
            runAction(async () => {
              await api.put('/api/config', {
                dolibarrUrl: dolibarrUrl.trim(),
                ...(dolibarrApiKey.trim() ? { dolibarrApiKey: dolibarrApiKey.trim() } : {}),
              });
              await refreshConfig();
              setDolibarrApiKey('');
              return 'Credenciales de Dolibarr guardadas correctamente.';
            }, 'Error guardando credenciales')
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#112240] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a335d] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          Guardar Credenciales
        </button>

        <button
          type="button"
          disabled={dolibarrBusy}
          onClick={() =>
            runAction(async () => {
              const res = await api.post<{
                ok: boolean;
                dolibarrVersion: string;
                userLogin?: string | null;
              }>('/api/dolibarr/test', {
                dolibarrUrl: dolibarrUrl.trim() || undefined,
                ...(dolibarrApiKey.trim() ? { dolibarrApiKey: dolibarrApiKey.trim() } : {}),
              });
              return `Conexión exitosa con Dolibarr v${res.dolibarrVersion}${
                res.userLogin ? ` (usuario: ${res.userLogin})` : ''
              }.`;
            }, 'Error probando conexión')
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${dolibarrBusy ? 'animate-spin' : ''}`} />
          Probar Conexión
        </button>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Sincronización de Clientes y Contactos (Fase 1)
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  created: number;
                  updated: number;
                  contactsSynced: number;
                }>('/api/dolibarr/clients/sync-pull', {});
                return `Importación lista: ${res.created} clientes nuevos, ${res.updated} actualizados, ${res.contactsSynced} contactos sincronizados (de ${res.fetched} en Dolibarr).`;
              }, 'Error importando clientes')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar desde Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  total: number;
                  pushed: number;
                  contactsSynced: number;
                  errors: Array<{ nombre: string; error: string }>;
                }>('/api/dolibarr/clients/sync-push', {});
                return `Envío completo: ${res.pushed}/${res.total} clientes y ${res.contactsSynced} contactos sincronizados.${
                  res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
                }`;
              }, 'Error enviando clientes')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#29A8DC] px-4 py-2 text-xs font-semibold text-[#29A8DC] hover:bg-sky-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar todos a Dolibarr
          </button>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Presupuestos y Proyectos (Fase 2)
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  created: number;
                  updated: number;
                  errors: Array<{ ref: string; error: string }>;
                }>('/api/dolibarr/quotes/sync-pull', {});
                return `Presupuestos importados (${res.fetched} en Dolibarr): +${res.created} nuevos, ${res.updated} vinculados/actualizados${
                  res.errors.length > 0 ? `, ${res.errors.length} con error` : ''
                }.`;
              }, 'Error importando presupuestos')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar Presupuestos desde Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  total: number;
                  pushed: number;
                  errors: Array<{ numero: string; error: string }>;
                }>('/api/dolibarr/quotes/sync-push', {});
                return `Presupuestos enviados: ${res.pushed}/${res.total}.${
                  res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
                }`;
              }, 'Error enviando presupuestos')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar Presupuestos a Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  created: number;
                  updated: number;
                  restored?: number;
                  skipped: Array<{ ref: string; reason: string }>;
                }>('/api/dolibarr/projects/sync-pull', {});
                return `Proyectos importados (${res.fetched} en Dolibarr): +${res.created} nuevos, ${res.updated} vinculados/actualizados${
                  res.restored ? `, ${res.restored} restaurados de papelera` : ''
                }${res.skipped.length > 0 ? `, ${res.skipped.length} omitidos` : ''}.`;
              }, 'Error importando proyectos')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar Proyectos desde Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  total: number;
                  pushed: number;
                  errors: Array<{ code: string; error: string }>;
                }>('/api/dolibarr/projects/sync-push', {});
                return `Proyectos enviados: ${res.pushed}/${res.total}.${
                  res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
                }`;
              }, 'Error enviando proyectos')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar Proyectos a Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  created: number;
                  updated: number;
                  skippedWithoutProject: number;
                }>('/api/dolibarr/tasks/sync-pull', {});
                return `Tareas importadas (${res.fetched} en Dolibarr): +${res.created} nuevas, ${res.updated} actualizadas${
                  res.skippedWithoutProject > 0
                    ? `, ${res.skippedWithoutProject} sin proyecto local`
                    : ''
                }.`;
              }, 'Error importando tareas')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar Tareas desde Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  total: number;
                  pushed: number;
                  errors: Array<{ title: string; error: string }>;
                }>('/api/dolibarr/tasks/sync-push', {});
                return `Tareas enviadas: ${res.pushed}/${res.total}.${
                  res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
                }`;
              }, 'Error enviando tareas')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar Tareas a Dolibarr
          </button>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-4">
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          Catálogo y Facturación (Fase 3)
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  productsCreated: number;
                  productsUpdated: number;
                  servicesCreated: number;
                  servicesUpdated: number;
                }>('/api/dolibarr/catalog/sync-pull', {});
                return `Catálogo importado (${res.fetched} en Dolibarr): +${res.productsCreated} prod. nuevos (${res.productsUpdated} vinc.), +${res.servicesCreated} serv. nuevos (${res.servicesUpdated} vinc.).`;
              }, 'Error importando catálogo')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar Catálogo desde Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                let totalProdPushed = 0;
                let totalServPushed = 0;
                let totalErrors = 0;
                let prodTotal = 0;
                let servTotal = 0;
                for (let round = 0; round < 30; round += 1) {
                  const res = await api.post<{
                    productsTotal: number;
                    productsPushed: number;
                    servicesTotal: number;
                    servicesPushed: number;
                    remaining: number;
                    errors: Array<{ codigo: string; error: string }>;
                  }>('/api/dolibarr/catalog/sync-push', { batchSize: 150 });
                  prodTotal = res.productsTotal;
                  servTotal = res.servicesTotal;
                  totalProdPushed += res.productsPushed;
                  totalServPushed += res.servicesPushed;
                  totalErrors += res.errors.length;
                  if (
                    res.remaining === 0 ||
                    (res.productsPushed === 0 && res.servicesPushed === 0)
                  ) {
                    break;
                  }
                }
                return `Catálogo enviado por lotes: +${totalProdPushed} prod. (total ${prodTotal}) y +${totalServPushed} serv. (total ${servTotal}).${
                  totalErrors > 0 ? ` (${totalErrors} con error)` : ''
                }`;
              }, 'Error enviando catálogo')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar Catálogo a Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  created: number;
                  updated: number;
                }>('/api/dolibarr/suppliers/sync-pull', {});
                onSuppliersSynced?.();
                return `Proveedores importados (${res.fetched} en Dolibarr): +${res.created} nuevos, ${res.updated} vinculados/actualizados.`;
              }, 'Error importando proveedores')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar Proveedores
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  total: number;
                  pushed: number;
                  errors: Array<{ nombre: string; error: string }>;
                }>('/api/dolibarr/suppliers/sync-push', {});
                return `Proveedores enviados: ${res.pushed}/${res.total}.${
                  res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
                }`;
              }, 'Error enviando proveedores')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar Proveedores
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  fetched: number;
                  created: number;
                  updated: number;
                  skippedWithoutProject: number;
                }>('/api/dolibarr/invoices/sync-pull', {});
                return `Facturas importadas (${res.fetched} en Dolibarr): +${res.created} nuevas, ${res.updated} actualizadas${
                  res.skippedWithoutProject > 0
                    ? `, ${res.skippedWithoutProject} omitidas sin proyecto`
                    : ''
                }.`;
              }, 'Error importando facturas')
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2295c4] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Importar Facturas desde Dolibarr
          </button>

          <button
            type="button"
            disabled={dolibarrBusy}
            onClick={() =>
              runAction(async () => {
                const res = await api.post<{
                  total: number;
                  pushed: number;
                  errors: Array<{ number: string; error: string }>;
                }>('/api/dolibarr/invoices/sync-push', {});
                return `Facturas enviadas: ${res.pushed}/${res.total}.${
                  res.errors.length > 0 ? ` (${res.errors.length} con error)` : ''
                }`;
              }, 'Error enviando facturas')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-[#112240] hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Enviar Facturas a Dolibarr
          </button>
        </div>
      </div>

      <DolibarrUsersSyncSection busy={dolibarrBusy} runAction={runAction} />
    </div>
  );
}
