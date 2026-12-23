import { useEffect, useState } from 'react';
import { ClipboardPaste, Layers, Pencil, Plus, Search } from 'lucide-react';
import { api } from '../../lib/api';
import { formatMoney, round2 } from '../../lib/format';
import { SupplierSelect } from '../SupplierSelect';
import type { Kit, Product, ServiceItem } from '../../types';
import type { DraftLine } from './types';

interface QuoteItemAdderPanelProps {
  isPrivileged: boolean;
  referenceMarkupPct: number;
  kits: Kit[];
  services: ServiceItem[];
  onAddProduct: (p: Product) => void;
  onAddKit: (k: Kit) => void;
  onAddService: (s: ServiceItem) => void;
  onAddExtraLine: (line: DraftLine) => void;
  onProviderAdded: (provider: string) => void;
  onOpenPasteModal: () => void;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export function QuoteItemAdderPanel({
  isPrivileged,
  referenceMarkupPct,
  kits,
  services,
  onAddProduct,
  onAddKit,
  onAddService,
  onAddExtraLine,
  onProviderAdded,
  onOpenPasteModal,
  onToast,
  onError,
}: QuoteItemAdderPanelProps) {
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);

  const [extraDesc, setExtraDesc] = useState('');
  const [extraPrice, setExtraPrice] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [extraSaveToCatalog, setExtraSaveToCatalog] = useState(false);
  const [extraProvider, setExtraProvider] = useState('');
  const [extraCode, setExtraCode] = useState('');
  const [extraBrand, setExtraBrand] = useState('');
  const [extraIva, setExtraIva] = useState('21');

  useEffect(() => {
    if (searchQ.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await api.get<Product[]>(
        `/api/products/search?q=${encodeURIComponent(searchQ.trim())}`,
      );
      setSearchResults(res);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  const handlePrefillFromCatalog = (p: Product) => {
    setExtraCode(p.codigo);
    setExtraDesc(p.descripcion);
    setExtraPrice(p.costoBaseUsd !== undefined ? String(p.costoBaseUsd) : '');
    setExtraBrand(p.marca || '');
    setExtraProvider(p.proveedor || '');
    setExtraIva(String(p.iva ?? 21));
    setExtraSaveToCatalog(true);
    setSearchQ('');
    setSearchResults([]);
  };

  const handleAddExtra = async () => {
    const desc = extraDesc.trim();
    const val = parseFloat(extraPrice) || 0;
    const qty = Math.max(parseInt(extraQty, 10) || 1, 1);
    const ivaNum = parseFloat(extraIva) || 21;
    if (!desc || val <= 0) return;

    if (isPrivileged && extraSaveToCatalog) {
      try {
        const autoCode = extraCode.trim() || `MAN-${Date.now().toString().slice(-6)}`;
        const created = await api.post<Product & { upsertedAction?: 'created' | 'updated' }>(
          '/api/products',
          {
            codigo: autoCode,
            descripcion: desc,
            marca: extraBrand.trim() || null,
            proveedor: extraProvider.trim() || 'MANUAL',
            costoBaseUsd: val,
            iva: ivaNum,
            stockTotal: 0,
            upsert: true,
          },
        );

        onAddExtraLine({
          localId: `P-${created.id}-${Date.now()}`,
          itemType: 'PRODUCT',
          productId: created.id,
          codigo: created.codigo,
          descripcion: created.descripcion,
          marca: created.marca,
          unidad: 'unidad',
          costoBaseUsd: created.costoBaseUsd,
          referenceMarkupPct: null,
          precioReferenciaUsd: created.precioReferenciaUsd,
          ivaPct: created.iva ?? 21,
          descuentoPct: 0,
          cantidad: qty,
        });
        if (extraProvider.trim()) onProviderAdded(extraProvider.trim());
        onToast(
          created.upsertedAction === 'updated'
            ? `Ítem "${created.codigo}" (${created.proveedor || 'MANUAL'}) actualizado en catálogo y agregado`
            : `Ítem "${created.codigo}" (${created.proveedor || 'MANUAL'}) guardado en catálogo y agregado`,
        );
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Error guardando ítem en catálogo');
        return;
      }
    } else {
      onAddExtraLine({
        localId: `E-${Date.now()}`,
        itemType: 'EXTRA',
        codigo: extraCode.trim() || 'EXTRA',
        descripcion: desc,
        marca: extraBrand.trim() || null,
        unidad: 'unidad',
        costoBaseUsd: isPrivileged ? val : undefined,
        referenceMarkupPct: null,
        precioReferenciaUsd: isPrivileged ? round2(val * (1 + referenceMarkupPct / 100)) : val,
        ivaPct: ivaNum,
        descuentoPct: 0,
        cantidad: qty,
      });
    }

    setExtraDesc('');
    setExtraPrice('');
    setExtraQty('1');
    setExtraCode('');
    setExtraBrand('');
    setExtraSaveToCatalog(false);
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="relative rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">
            Agregar Producto del Catálogo
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Código, descripción o marca..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#00a3e0]"
            />
          </div>
          {searchResults.length > 0 && (
            <div className="absolute right-4 left-4 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {searchResults.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    onAddProduct(p);
                    setSearchQ('');
                    setSearchResults([]);
                  }}
                  className="flex cursor-pointer items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-sky-50"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#112240]">
                      <span>{p.codigo}</span>
                      {p.proveedor && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#0C3A5E]">
                          {p.proveedor}
                        </span>
                      )}
                      {p.isPriceStale && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          ⚠ {p.priceAgeDays}d
                        </span>
                      )}
                    </div>
                    <div className="truncate text-slate-600">{p.descripcion}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.marca || '-'} • Stock: {p.stockTotal} • IVA {p.iva}%
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-right">
                    <div>
                      <div className="font-bold text-slate-800">
                        {formatMoney(p.precioReferenciaUsd, 'USD')}
                      </div>
                      {isPrivileged && p.costoBaseUsd !== undefined && (
                        <div className="text-[10px] text-slate-400">
                          Costo: {formatMoney(p.costoBaseUsd, 'USD')}
                        </div>
                      )}
                    </div>
                    {isPrivileged && (
                      <button
                        type="button"
                        title="Cargar en formulario para editar / clonar con otro proveedor"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrefillFromCatalog(p);
                        }}
                        className="rounded border border-slate-200 bg-white p-1.5 text-[#0C3A5E] hover:border-[#29A8DC] hover:bg-sky-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
            <Layers className="h-3.5 w-3.5" /> Kits Estandarizados
          </div>
          <select
            defaultValue=""
            onChange={(e) => {
              const kit = kits.find((k) => k.id === Number(e.target.value));
              if (kit) onAddKit(kit);
              e.target.value = '';
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="">-- Elegir Kit para agregar --</option>
            {kits.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nombre} ({formatMoney(k.totalReferenciaUsd, 'USD')})
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">
            Servicios Tabulados IOTEC
          </div>
          <select
            defaultValue=""
            onChange={(e) => {
              const srv = services.find((s) => s.id === Number(e.target.value));
              if (srv) onAddService(srv);
              e.target.value = '';
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="">-- Elegir Servicio para agregar --</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.descripcion} ({formatMoney(s.precioReferenciaUsd, 'USD')} / {s.unidad})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase text-slate-500">
            Agregar Extra / Ferretería / Cableado
          </div>
          <button
            type="button"
            onClick={onOpenPasteModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#29A8DC] bg-[#29A8DC]/10 px-3 py-1.5 text-xs font-semibold text-[#0C3A5E] hover:bg-[#29A8DC]/20"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-[#29A8DC]" />
            Pegar Excel / CSV
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-6">
          <input
            type="text"
            value={extraDesc}
            onChange={(e) => setExtraDesc(e.target.value)}
            placeholder="Descripción (ej. Cable UTP Cat6 100m)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none sm:col-span-3"
          />
          <input
            type="number"
            min="0"
            step="0.01"
            value={extraPrice}
            onChange={(e) => setExtraPrice(e.target.value)}
            placeholder={isPrivileged ? 'Costo base USD' : 'Precio ref. USD'}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
          />
          <input
            type="number"
            min="1"
            value={extraQty}
            onChange={(e) => setExtraQty(e.target.value)}
            placeholder="Cant."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
          />
          <button
            type="button"
            onClick={handleAddExtra}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#071A2B] px-3 py-2 text-sm font-medium text-white hover:bg-[#0C3A5E]"
          >
            <Plus className="h-4 w-4" /> Agregar
          </button>
        </div>

        {isPrivileged && (
          <div className="space-y-2 border-t border-slate-100 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0C3A5E]">
              <input
                type="checkbox"
                checked={extraSaveToCatalog}
                onChange={(e) => setExtraSaveToCatalog(e.target.checked)}
              />
              Guardar o actualizar en el Catálogo (upsert por Código + Proveedor)
            </label>

            {extraSaveToCatalog && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <SupplierSelect value={extraProvider} onChange={setExtraProvider} />
                <input
                  type="text"
                  value={extraCode}
                  onChange={(e) => setExtraCode(e.target.value)}
                  placeholder="Código (opcional, auto si vacío)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={extraBrand}
                  onChange={(e) => setExtraBrand(e.target.value)}
                  placeholder="Marca (opcional)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <select
                  value={extraIva}
                  onChange={(e) => setExtraIva(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                >
                  <option value="21">IVA 21%</option>
                  <option value="10.5">IVA 10.5%</option>
                  <option value="0">IVA 0%</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
