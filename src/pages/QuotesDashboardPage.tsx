import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Copy,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  CopyCheck,
  Edit3,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatMoney, QUOTE_STATUS_META, SALE_MODE_META } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import type { PaginatedResponse, Quote, QuoteStatus } from '../types';

interface QuotesResponse extends PaginatedResponse<Quote> {
  summary: Record<QuoteStatus, number>;
}

export function QuotesDashboardPage() {
  const navigate = useNavigate();
  const { isPrivileged, user } = useAuth();
  const canPullDolibarr = user?.role === 'ADMIN' || user?.role === 'PM';
  const [syncingQuoteId, setSyncingQuoteId] = useState<number | null>(null);
  const [pullingDolibarr, setPullingDolibarr] = useState(false);
  const [dolibarrFeedback, setDolibarrFeedback] = useState('');
  const [dolibarrError, setDolibarrError] = useState('');
  const [data, setData] = useState<QuotesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [modalidad, setModalidad] = useState('');
  const [currency, setCurrency] = useState('');
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadQuotes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: '15',
        ...(q ? { q } : {}),
        ...(status ? { status } : {}),
        ...(modalidad ? { modalidad } : {}),
        ...(currency ? { currency } : {}),
      });
      const res = await api.get<QuotesResponse>(`/api/quotes?${params.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [page, q, status, modalidad, currency]);

  useEffect(() => {
    const t = setTimeout(loadQuotes, 200);
    return () => clearTimeout(t);
  }, [loadQuotes]);

  const handleStatusChange = async (id: number, newStatus: QuoteStatus) => {
    await api.patch(`/api/quotes/${id}/status`, { status: newStatus });
    loadQuotes();
  };

  const handleClone = async (id: number) => {
    const refreshPrices = window.confirm(
      '¿Querés recalcular los precios con la lista vigente? (Aceptar = precios actuales, Cancelar = mantener precios originales)',
    );
    const cloned = await api.post<Quote>(`/api/quotes/${id}/clone`, { refreshPrices });
    navigate(`/quotes/${cloned.id}`);
  };

  const handleDelete = async (id: number, numero: string) => {
    if (!window.confirm(`¿Eliminar el presupuesto ${numero}?`)) return;
    await api.delete(`/api/quotes/${id}`);
    loadQuotes();
  };

  const handleCopyShareLink = async (quote: Quote) => {
    const url = `${window.location.origin}/p/${quote.shareToken}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(quote.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handlePullFromDolibarr = async () => {
    setPullingDolibarr(true);
    setDolibarrError('');
    setDolibarrFeedback('');
    try {
      const res = await api.post<{
        fetched: number;
        created: number;
        updated: number;
        errors: Array<{ ref: string; error: string }>;
      }>('/api/dolibarr/quotes/sync-pull', {});
      setDolibarrFeedback(
        `Presupuestos importados (${res.fetched} en Dolibarr): +${res.created} nuevos, ${res.updated} actualizados${
          res.errors.length > 0 ? `, ${res.errors.length} con error` : ''
        }.`,
      );
      await loadQuotes();
    } catch (err) {
      setDolibarrError(
        err instanceof Error ? err.message : 'Error importando presupuestos desde Dolibarr',
      );
    } finally {
      setPullingDolibarr(false);
    }
  };

  const summary = data?.summary ?? { DRAFT: 0, SENT: 0, APPROVED: 0, REJECTED: 0, EXPIRED: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#112240]">Presupuestos y Propuestas</h1>
          <p className="text-sm text-slate-500">Historial, estados y seguimiento comercial</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canPullDolibarr && (
            <button
              type="button"
              disabled={pullingDolibarr}
              onClick={handlePullFromDolibarr}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#29A8DC] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0C3A5E] transition hover:bg-sky-50 disabled:opacity-50"
            >
              <Download className="h-4 w-4 text-[#29A8DC]" />
              {pullingDolibarr ? 'Importando...' : 'Importar de Dolibarr'}
            </button>
          )}
          <Link
            to="/quotes/new"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#00a3e0] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#008ec4]"
          >
            <Plus className="h-4 w-4" />
            Nuevo Presupuesto
          </Link>
        </div>
      </div>

      {dolibarrFeedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {dolibarrFeedback}
        </div>
      )}
      {dolibarrError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {dolibarrError}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(['DRAFT', 'SENT', 'APPROVED', 'REJECTED'] as QuoteStatus[]).map((st) => {
          const meta = QUOTE_STATUS_META[st];
          return (
            <button
              key={st}
              onClick={() => {
                setStatus(status === st ? '' : st);
                setPage(1);
              }}
              className={`rounded-xl border bg-white p-4 text-left transition hover:shadow-sm ${
                status === st ? 'border-[#00a3e0] ring-2 ring-[#00a3e0]/20' : 'border-slate-200'
              }`}
            >
              <div className="text-xs font-medium text-slate-500">{meta.label}</div>
              <div className="mt-1 text-2xl font-bold text-[#112240]">{summary[st] ?? 0}</div>
            </button>
          );
        })}
      </div>

      {/* Filtros */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar por número, proyecto o cliente..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#00a3e0]"
          />
        </div>
        <select
          value={modalidad}
          onChange={(e) => {
            setModalidad(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
        >
          <option value="">Todas las modalidades</option>
          <option value="IOTEC">Metodología IOTEC</option>
          <option value="VENTA_RAPIDA">Venta Rápida</option>
        </select>
        <select
          value={currency}
          onChange={(e) => {
            setCurrency(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
        >
          <option value="">Todas las monedas</option>
          <option value="USD">USD</option>
          <option value="ARS">ARS</option>
        </select>
      </div>

      {dolibarrError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {dolibarrError}
        </div>
      )}

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Proyecto / Cliente</th>
                <th className="px-4 py-3">Modalidad</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Cargando presupuestos...
                  </td>
                </tr>
              )}
              {!loading && (!data || data.items.length === 0) && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No se encontraron presupuestos.
                  </td>
                </tr>
              )}
              {!loading &&
                data?.items.map((qt) => {
                  const modMeta = SALE_MODE_META[qt.modalidad];
                  return (
                    <tr key={qt.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-[#112240]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{qt.numero}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              qt.documentType === 'CARTA_OFERTA'
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-sky-50 text-[#0C3A5E]'
                            }`}
                          >
                            {qt.documentType === 'CARTA_OFERTA' ? 'Carta Oferta' : 'Presupuesto'}
                          </span>
                          {qt.dolibarrId && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Dolibarr #{qt.dolibarrId}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-normal text-slate-400">v{qt.version}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {qt.projectName || 'Sin título'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {qt.client?.nombre || 'Sin cliente asignado'} • {qt._count?.items ?? 0}{' '}
                          ítems
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${modMeta.badgeClass}`}
                        >
                          {modMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={qt.status}
                          onChange={(e) => handleStatusChange(qt.id, e.target.value as QuoteStatus)}
                          className={`rounded-full border px-2.5 py-1 text-xs font-semibold outline-none ${QUOTE_STATUS_META[qt.status].badgeClass}`}
                        >
                          {(Object.keys(QUOTE_STATUS_META) as QuoteStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {QUOTE_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatMoney(qt.total, qt.currency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDate(qt.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {isPrivileged && qt.clientId && (
                            <button
                              type="button"
                              disabled={syncingQuoteId === qt.id}
                              onClick={async () => {
                                setSyncingQuoteId(qt.id);
                                setDolibarrError('');
                                try {
                                  await api.post(`/api/dolibarr/quotes/${qt.id}/push`, {});
                                  await loadQuotes();
                                } catch (err) {
                                  setDolibarrError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Error enviando a Dolibarr',
                                  );
                                } finally {
                                  setSyncingQuoteId(null);
                                }
                              }}
                              title={qt.dolibarrId ? 'Actualizar en Dolibarr' : 'Enviar a Dolibarr'}
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-sky-50 hover:text-[#29A8DC] disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-4 w-4 ${syncingQuoteId === qt.id ? 'animate-spin' : ''}`}
                              />
                            </button>
                          )}
                          <Link
                            to={`/quotes/${qt.id}`}
                            title="Editar"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#112240]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Link>
                          <button
                            onClick={() => handleClone(qt.id)}
                            title="Clonar / Nueva versión"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#112240]"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleCopyShareLink(qt)}
                            title="Copiar link público"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#00a3e0]"
                          >
                            {copiedId === qt.id ? (
                              <CopyCheck className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <ExternalLink className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            onClick={() => handleDelete(qt.id, qt.numero)}
                            title="Eliminar"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            <span>
              Página {data.page} de {data.totalPages} ({data.total} resultados)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
