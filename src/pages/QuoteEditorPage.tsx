import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardPaste,
  Copy,
  CopyCheck,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney, round2 } from '../lib/format';
import { downloadOfferLetterDoc } from '../lib/docExport';
import { useAuth } from '../context/AuthContext';
import { ExcelPasteModal, type PastedQuoteLine } from '../components/ExcelPasteModal';
import { SupplierSelect } from '../components/SupplierSelect';
import type {
  Client,
  Currency,
  Kit,
  PaginatedResponse,
  Product,
  ProposalData,
  Quote,
  QuoteItemType,
  SaleMode,
  ServiceItem,
} from '../types';

interface DraftLine {
  localId: string;
  itemType: QuoteItemType;
  productId?: number | null;
  serviceId?: number | null;
  codigo: string;
  descripcion: string;
  marca?: string | null;
  unidad?: string | null;
  optionGroup?: string | null;
  costoBaseUsd?: number;
  referenceMarkupPct?: number | null;
  precioReferenciaUsd: number;
  isPriceStale?: boolean;
  priceAgeDays?: number;
  ivaPct: number;
  descuentoPct: number;
  cantidad: number;
}

export function QuoteEditorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, config, isPrivileged } = useAuth();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [buildingTemplate, setBuildingTemplate] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Catálogos auxiliares
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [kits, setKits] = useState<Kit[]>([]);

  // Cabecera del presupuesto
  const [numero, setNumero] = useState('');
  const [shareToken, setShareToken] = useState('');
  const [opportunityId, setOpportunityId] = useState<number | null>(() => {
    if (isEdit) return null;
    const raw = Number(searchParams.get('opportunityId'));
    return raw && !Number.isNaN(raw) ? raw : null;
  });
  const [opportunityTitle, setOpportunityTitle] = useState<string>('');
  const [managerApproved, setManagerApproved] = useState(false);
  const [managerApprovedByName, setManagerApprovedByName] = useState('');
  const [approvingManager, setApprovingManager] = useState(false);
  const [clientId, setClientId] = useState<number | ''>(() => {
    if (isEdit) return '';
    const raw = Number(searchParams.get('clientId'));
    return raw && !Number.isNaN(raw) ? raw : '';
  });
  const [modalidad, setModalidad] = useState<SaleMode>('IOTEC');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [exchangeRate, setExchangeRate] = useState<number>(config?.defaultUsdRate ?? 1200);
  const [referenceMarkupPct, setReferenceMarkupPct] = useState<number>(config?.referenceMarkupPct ?? 30);
  const [sellerMarkupPct, setSellerMarkupPct] = useState<number>(user?.defaultMarkupPct ?? 0);
  const [projectName, setProjectName] = useState(() =>
    isEdit ? '' : searchParams.get('projectName') || ''
  );
  const [projectDescription, setProjectDescription] = useState('');
  const [scope, setScope] = useState('');
  const [outOfScope, setOutOfScope] = useState('');
  const [solution, setSolution] = useState('');
  const [proposalData, setProposalData] = useState<ProposalData | null>(null);
  const [offerLetter, setOfferLetter] = useState('');
  const [generatingOffer, setGeneratingOffer] = useState(false);
  const [notes, setNotes] = useState('');

  const [lines, setLines] = useState<DraftLine[]>([]);

  // Buscador de productos
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);

  // Extra manual + Guardar en catálogo
  const [extraDesc, setExtraDesc] = useState('');
  const [extraPrice, setExtraPrice] = useState('');
  const [extraQty, setExtraQty] = useState('1');
  const [extraSaveToCatalog, setExtraSaveToCatalog] = useState(false);
  const [extraProvider, setExtraProvider] = useState('');
  const [extraCode, setExtraCode] = useState('');
  const [extraBrand, setExtraBrand] = useState('');
  const [extraIva, setExtraIva] = useState('21');
  const [knownProviders, setKnownProviders] = useState<string[]>([]);
  const [showPasteModal, setShowPasteModal] = useState(false);

  // Modal cliente rápido
  const [showClientModal, setShowClientModal] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientCuit, setNewClientCuit] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');

  useEffect(() => {
    const loadAux = async () => {
      const [clientsRes, srvRes, kitsRes, prodMeta] = await Promise.all([
        api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
        api.get<ServiceItem[]>('/api/services'),
        api.get<Kit[]>('/api/kits'),
        api.get<{ filters: { proveedores: string[] } }>('/api/products?pageSize=1'),
      ]);
      setClients(clientsRes.items);
      setServices(srvRes);
      setKits(kitsRes);
      setKnownProviders(prodMeta.filters?.proveedores || []);
    };
    loadAux();
  }, []);

  useEffect(() => {
    if (!id) return;
    const loadQuote = async () => {
      setLoading(true);
      try {
        const q = await api.get<Quote>(`/api/quotes/${id}`);
        setNumero(q.numero);
        setShareToken(q.shareToken);
        setOpportunityId(q.opportunityId ?? null);
        setOpportunityTitle(q.opportunity?.title ?? '');
        setManagerApproved(Boolean(q.managerApproved));
        setManagerApprovedByName(q.managerApprovedBy?.nombre ?? '');
        setClientId(q.clientId ?? '');
        setModalidad(q.modalidad);
        setCurrency(q.currency);
        setExchangeRate(q.exchangeRate > 1 ? q.exchangeRate : config?.defaultUsdRate ?? 1200);
        if (q.referenceMarkupPct !== undefined) setReferenceMarkupPct(q.referenceMarkupPct);
        setSellerMarkupPct(q.sellerMarkupPct);
        setProjectName(q.projectName ?? '');
        setProjectDescription(q.projectDescription ?? '');
        setScope(q.scope ?? '');
        setOutOfScope(q.outOfScope ?? '');
        setSolution(q.solution ?? '');
        setProposalData(q.proposalData ?? null);
        setOfferLetter(q.offerLetter ?? '');
        setNotes(q.notes ?? '');
        setLines(
          q.items.map((it, idx) => ({
            localId: `${it.id ?? idx}-${Date.now()}`,
            itemType: it.itemType,
            productId: it.productId,
            serviceId: it.serviceId,
            codigo: it.codigo,
            descripcion: it.descripcion,
            marca: it.marca,
            unidad: it.unidad,
            optionGroup: it.optionGroup ?? null,
            costoBaseUsd: it.costoBaseUsd,
            referenceMarkupPct: it.referenceMarkupPct ?? null,
            precioReferenciaUsd: it.precioReferenciaUsd,
            ivaPct: it.ivaPct,
            descuentoPct: it.descuentoPct,
            cantidad: it.cantidad,
          }))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error cargando presupuesto');
      } finally {
        setLoading(false);
      }
    };
    loadQuote();
  }, [id, config?.defaultUsdRate]);

  useEffect(() => {
    if (searchQ.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await api.get<Product[]>(
        `/api/products/search?q=${encodeURIComponent(searchQ.trim())}`
      );
      setSearchResults(res);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const addProductLine = (p: Product) => {
    setLines(prev => {
      const existing = prev.find(l => l.itemType === 'PRODUCT' && l.productId === p.id);
      if (existing) {
        return prev.map(l =>
          l.localId === existing.localId ? { ...l, cantidad: l.cantidad + 1 } : l
        );
      }
      return [
        ...prev,
        {
          localId: `P-${p.id}-${Date.now()}`,
          itemType: 'PRODUCT',
          productId: p.id,
          codigo: p.codigo,
          descripcion: p.descripcion,
          marca: p.marca,
          unidad: 'unidad',
          costoBaseUsd: p.costoBaseUsd,
          precioReferenciaUsd: p.precioReferenciaUsd,
          isPriceStale: p.isPriceStale,
          priceAgeDays: p.priceAgeDays,
          ivaPct: p.iva ?? 21,
          descuentoPct: 0,
          cantidad: 1,
        },
      ];
    });
    setSearchQ('');
    setSearchResults([]);
  };

  const addServiceLine = (s: ServiceItem) => {
    setLines(prev => [
      ...prev,
      {
        localId: `S-${s.id}-${Date.now()}`,
        itemType: 'SERVICE',
        serviceId: s.id,
        codigo: s.codigo,
        descripcion: s.descripcion,
        unidad: s.unidad,
        costoBaseUsd: s.costoBaseUsd,
        precioReferenciaUsd: s.precioReferenciaUsd,
        ivaPct: s.iva ?? 21,
        descuentoPct: 0,
        cantidad: 1,
      },
    ]);
  };

  const addKitLines = (kit: Kit) => {
    const newLines: DraftLine[] = [];
    kit.items.forEach((ki, idx) => {
      if (ki.product) {
        newLines.push({
          localId: `KP-${ki.product.id}-${Date.now()}-${idx}`,
          itemType: 'PRODUCT',
          productId: ki.product.id,
          codigo: ki.product.codigo,
          descripcion: ki.product.descripcion,
          marca: ki.product.marca,
          unidad: 'unidad',
          costoBaseUsd: ki.product.costoBaseUsd,
          precioReferenciaUsd: ki.product.precioReferenciaUsd,
          ivaPct: ki.product.iva ?? 21,
          descuentoPct: 0,
          cantidad: ki.cantidad,
        });
      } else if (ki.service) {
        newLines.push({
          localId: `KS-${ki.service.id}-${Date.now()}-${idx}`,
          itemType: 'SERVICE',
          serviceId: ki.service.id,
          codigo: ki.service.codigo,
          descripcion: ki.service.descripcion,
          unidad: ki.service.unidad,
          costoBaseUsd: ki.service.costoBaseUsd,
          precioReferenciaUsd: ki.service.precioReferenciaUsd,
          ivaPct: ki.service.iva ?? 21,
          descuentoPct: 0,
          cantidad: ki.cantidad,
        });
      }
    });
    setLines(prev => [...prev, ...newLines]);
    showToast(`Kit "${kit.nombre}" agregado (${newLines.length} ítems)`);
  };

  const addExtraLine = async () => {
    const desc = extraDesc.trim();
    const val = parseFloat(extraPrice) || 0;
    const qty = Math.max(parseInt(extraQty, 10) || 1, 1);
    const ivaNum = parseFloat(extraIva) || 21;
    if (!desc || val <= 0) return;

    if (isPrivileged && extraSaveToCatalog) {
      try {
        const autoCode = extraCode.trim() || `MAN-${Date.now().toString().slice(-6)}`;
        const created = await api.post<Product>('/api/products', {
          codigo: autoCode,
          descripcion: desc,
          marca: extraBrand.trim() || null,
          proveedor: extraProvider.trim() || 'MANUAL',
          costoBaseUsd: val,
          iva: ivaNum,
          stockTotal: 0,
        });

        setLines(prev => [
          ...prev,
          {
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
          },
        ]);
        if (extraProvider.trim() && !knownProviders.includes(extraProvider.trim())) {
          setKnownProviders(prev => [...prev, extraProvider.trim()]);
        }
        showToast(`Ítem "${created.codigo}" guardado en catálogo y agregado`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error guardando ítem en catálogo');
        return;
      }
    } else {
      const newLine: DraftLine = {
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
      };
      setLines(prev => [...prev, newLine]);
    }

    setExtraDesc('');
    setExtraPrice('');
    setExtraQty('1');
    setExtraCode('');
    setExtraBrand('');
    setExtraSaveToCatalog(false);
  };

  const handlePastedLines = (pasted: PastedQuoteLine[]) => {
    const newLines: DraftLine[] = pasted.map((p, idx) => ({
      localId: `PASTE-${Date.now()}-${idx}`,
      itemType: p.itemType,
      productId: p.productId ?? null,
      codigo: p.codigo,
      descripcion: p.descripcion,
      marca: p.marca ?? null,
      unidad: 'unidad',
      costoBaseUsd: p.costoBaseUsd,
      referenceMarkupPct: null,
      precioReferenciaUsd: p.precioReferenciaUsd,
      ivaPct: p.ivaPct,
      descuentoPct: 0,
      cantidad: p.cantidad,
    }));
    setLines(prev => [...prev, ...newLines]);
    setShowPasteModal(false);
    showToast(`${newLines.length} ítems agregados desde Excel`);
  };

  const updateLine = (localId: string, patch: Partial<DraftLine>) => {
    setLines(prev => prev.map(l => (l.localId === localId ? { ...l, ...patch } : l)));
  };

  const removeLine = (localId: string) => {
    setLines(prev => prev.filter(l => l.localId !== localId));
  };

  // Cálculo preview en vivo consistente con el backend
  const computed = useMemo(() => {
    const rate = currency === 'ARS' ? (exchangeRate || 1) : 1;
    const sellerFactor = 1 + (sellerMarkupPct || 0) / 100;

    let subtotal = 0;
    let totalIva = 0;
    let total = 0;
    let totalCostoUsd = 0;
    let totalRefUsd = 0;

    const detailed = lines.map(l => {
      const effectiveRefPct =
        l.referenceMarkupPct !== null && l.referenceMarkupPct !== undefined
          ? l.referenceMarkupPct
          : referenceMarkupPct;

      const effectiveRefUsd =
        isPrivileged && l.costoBaseUsd !== undefined
          ? round2(l.costoBaseUsd * (1 + effectiveRefPct / 100))
          : l.precioReferenciaUsd;

      const discountFactor = 1 - Math.min(Math.max(l.descuentoPct || 0, 0), 100) / 100;
      const unitPrice = round2(effectiveRefUsd * sellerFactor * discountFactor * rate);
      const lineSub = round2(unitPrice * l.cantidad);
      const lineIva = round2(lineSub * ((l.ivaPct || 0) / 100));
      const lineTotal = round2(lineSub + lineIva);

      subtotal = round2(subtotal + lineSub);
      totalIva = round2(totalIva + lineIva);
      total = round2(total + lineTotal);
      totalCostoUsd = round2(totalCostoUsd + (l.costoBaseUsd ?? 0) * l.cantidad);
      totalRefUsd = round2(totalRefUsd + effectiveRefUsd * l.cantidad);

      return { ...l, precioReferenciaUsd: effectiveRefUsd, unitPrice, lineSub, lineTotal };
    });

    return { detailed, subtotal, totalIva, total, totalCostoUsd, totalRefUsd };
  }, [lines, currency, exchangeRate, sellerMarkupPct, referenceMarkupPct, isPrivileged]);

  const buildPayload = () => ({
    clientId: clientId === '' ? null : Number(clientId),
    opportunityId,
    modalidad,
    currency,
    exchangeRate: currency === 'ARS' ? exchangeRate : 1,
    ...(isPrivileged ? { referenceMarkupPct } : {}),
    sellerMarkupPct,
    projectName: projectName.trim() || null,
    projectDescription: projectDescription.trim() || null,
    scope: scope.trim() || null,
    outOfScope: outOfScope.trim() || null,
    solution: solution.trim() || null,
    proposalData,
    offerLetter: offerLetter.trim() || null,
    notes: notes.trim() || null,
    items: lines.map(l => ({
      itemType: l.itemType,
      productId: l.productId ?? null,
      serviceId: l.serviceId ?? null,
      codigo: l.codigo,
      descripcion: l.descripcion,
      marca: l.marca ?? null,
      unidad: l.unidad ?? null,
      optionGroup: l.optionGroup?.trim() || null,
      ...(isPrivileged && l.costoBaseUsd !== undefined ? { costoBaseUsd: l.costoBaseUsd } : {}),
      ...(isPrivileged ? { referenceMarkupPct: l.referenceMarkupPct ?? null } : {}),
      ...(!isPrivileged ? { precioReferenciaUsd: l.precioReferenciaUsd } : {}),
      ivaPct: l.ivaPct,
      descuentoPct: l.descuentoPct,
      cantidad: l.cantidad,
    })),
  });

  const handleSave = async (): Promise<Quote | null> => {
    if (lines.length === 0) {
      setError('Agregá al menos un ítem al presupuesto.');
      return null;
    }
    setError('');
    setSaving(true);
    try {
      const saved = isEdit
        ? await api.put<Quote>(`/api/quotes/${id}`, buildPayload())
        : await api.post<Quote>('/api/quotes', buildPayload());
      setNumero(saved.numero);
      setShareToken(saved.shareToken);
      showToast(`Presupuesto ${saved.numero} guardado`);
      if (!isEdit) {
        navigate(`/quotes/${saved.id}`, { replace: true });
      }
      return saved;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleBuildProposalTemplate = async () => {
    setError('');
    if (proposalData) {
      const ok = window.confirm(
        '¿Querés regenerar el esqueleto de la Carta Oferta? Esto reemplazará los textos actuales de las cláusulas.'
      );
      if (!ok) return;
    }

    let targetId = id;
    if (!targetId) {
      const saved = await handleSave();
      if (!saved) return;
      targetId = String(saved.id);
    } else {
      await handleSave();
    }

    setBuildingTemplate(true);
    try {
      const res = await api.post<{ proposalData: ProposalData }>(
        `/api/quotes/${targetId}/proposal-template`
      );
      setProposalData(res.proposalData);
      showToast('Plantilla 8 Condiciones IOTEK cargada. Podés editar cada sección.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error generando plantilla');
    } finally {
      setBuildingTemplate(false);
    }
  };

  const handleGenerateOfferLetter = async () => {
    if (computed.detailed.length === 0) {
      setError('Agregá al menos un ítem al presupuesto antes de generar la Carta de Oferta.');
      return;
    }
    setError('');
    setGeneratingOffer(true);
    try {
      const selectedClient = clients.find(c => c.id === Number(clientId)) || null;
      const res = await api.post<{ offerLetter: string }>('/api/quotes/generate-offer-letter', {
        ...(id ? { quoteId: Number(id) } : {}),
        numero: numero || null,
        modalidad,
        currency,
        projectName: projectName.trim() || null,
        projectDescription: projectDescription.trim() || null,
        scope: scope.trim() || null,
        outOfScope: outOfScope.trim() || null,
        solution: solution.trim() || null,
        notes: notes.trim() || null,
        client: selectedClient
          ? {
              nombre: selectedClient.nombre,
              cuit: selectedClient.cuit,
              direccion: selectedClient.direccion,
            }
          : null,
        items: computed.detailed.map(l => ({
          descripcion: l.descripcion,
          cantidad: l.cantidad,
          unidad: l.unidad || 'unidad',
          optionGroup: l.optionGroup?.trim() || null,
          precioUnitario: l.unitPrice,
          ivaPct: l.ivaPct,
          totalLinea: l.lineTotal,
        })),
        subtotal: computed.subtotal,
        totalIva: computed.totalIva,
        total: computed.total,
      });
      setOfferLetter(res.offerLetter);
      showToast(
        id
          ? 'Carta de Oferta generada y guardada en la base de datos.'
          : 'Carta de Oferta generada. Guardá el presupuesto para persistirla.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error generando Carta de Oferta con IA');
    } finally {
      setGeneratingOffer(false);
    }
  };

  const handleDownloadDoc = () => {
    if (!offerLetter.trim()) return;
    const selectedClient = clients.find(c => c.id === Number(clientId)) || null;
    downloadOfferLetterDoc({
      numero: numero || 'borrador',
      projectName: projectName.trim() || undefined,
      companyName: config?.companyName,
      companyCuit: config?.companyCuit,
      clientName: selectedClient?.nombre,
      currency,
      items: computed.detailed.map(l => ({
        codigo: l.codigo,
        descripcion: l.descripcion,
        cantidad: l.cantidad,
        unidad: l.unidad,
        optionGroup: l.optionGroup?.trim() || null,
        precioUnitario: l.unitPrice,
        ivaPct: l.ivaPct,
        totalLinea: l.lineTotal,
      })),
      subtotal: computed.subtotal,
      totalIva: computed.totalIva,
      total: computed.total,
      offerLetter,
    });
  };

  const updateProposalField = (field: keyof ProposalData, value: string) => {
    setProposalData(prev => (prev ? { ...prev, [field]: value } : prev));
  };

  const handleCreateQuickClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) return;
    const created = await api.post<Client>('/api/clients', {
      nombre: newClientName.trim(),
      cuit: newClientCuit.trim() || null,
      email: newClientEmail.trim() || null,
      telefono: newClientPhone.trim() || null,
    });
    setClients(prev => [created, ...prev]);
    setClientId(created.id);
    setNewClientName('');
    setNewClientCuit('');
    setNewClientEmail('');
    setNewClientPhone('');
    setShowClientModal(false);
    showToast(`Cliente "${created.nombre}" creado`);
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Cargando presupuesto...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/quotes')}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-[#112240]">
              {isEdit ? `Presupuesto ${numero}` : 'Nuevo Presupuesto'}
            </h1>
            <p className="text-xs text-slate-500">
              {isPrivileged
                ? `Recargo de referencia activo: ${config?.referenceMarkupPct ?? 30}%`
                : 'Los precios de referencia ya incluyen el margen base de distribuidor.'}
            </p>
            {opportunityId && (
              <Link
                to={`/pipeline?open=${opportunityId}`}
                className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 hover:bg-sky-100"
              >
                Vinculado a oportunidad{opportunityTitle ? `: ${opportunityTitle}` : ` #${opportunityId}`}
              </Link>
            )}
            {isEdit && managerApproved && (
              <span className="mt-1 ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Autorizado{managerApprovedByName ? ` por ${managerApprovedByName}` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {shareToken && (
            <>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(`${window.location.origin}/p/${shareToken}`);
                  showToast('Link público copiado al portapapeles');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <CopyCheck className="h-4 w-4 text-emerald-600" />
                Copiar link
              </button>
              <a
                href={`/p/${shareToken}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-4 w-4 text-[#00a3e0]" />
                Vista Cliente / PDF
              </a>
            </>
          )}
          {isEdit && isPrivileged && (
            <button
              type="button"
              disabled={approvingManager}
              onClick={async () => {
                setApprovingManager(true);
                try {
                  const res = await api.post<Quote>(`/api/quotes/${id}/manager-approve`, {
                    approved: !managerApproved,
                  });
                  setManagerApproved(Boolean(res.managerApproved));
                  setManagerApprovedByName(res.managerApprovedBy?.nombre ?? '');
                  showToast(
                    res.managerApproved
                      ? 'Presupuesto autorizado internamente'
                      : 'Autorización interna revocada',
                  );
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Error al autorizar');
                } finally {
                  setApprovingManager(false);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                managerApproved
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-300 bg-white text-[#112240] hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {managerApproved ? 'Revocar autorización' : 'Autorizar Presupuesto'}
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#112240] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1a335d] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Cabecera comercial */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Proyecto / Título</label>
          <input
            type="text"
            value={projectName}
            onChange={e => setProjectName(e.target.value)}
            placeholder="Ej. Sistema CCTV + Alarma — Depósito Sur"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          />
        </div>

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Cliente</label>
          <div className="flex gap-2">
            <select
              value={clientId}
              onChange={e => setClientId(e.target.value ? Number(e.target.value) : '')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
            >
              <option value="">-- Sin cliente asignado --</option>
              {clients.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nombre} {c.cuit ? `(${c.cuit})` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowClientModal(true)}
              title="Crear cliente rápido"
              className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-slate-600 hover:bg-slate-50"
            >
              <UserPlus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Modalidad</label>
          <select
            value={modalidad}
            onChange={e => setModalidad(e.target.value as SaleMode)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="IOTEC">Metodología IOTEC (Integral)</option>
            <option value="VENTA_RAPIDA">Venta Rápida (Solo equipos)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
          <select
            value={currency}
            onChange={e => setCurrency(e.target.value as Currency)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="USD">Dólares (USD)</option>
            <option value="ARS">Pesos (ARS)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Tipo de cambio (ARS/USD)
          </label>
          <input
            type="number"
            min="1"
            step="0.01"
            disabled={currency !== 'ARS'}
            value={currency === 'ARS' ? exchangeRate : 1}
            onChange={e => setExchangeRate(parseFloat(e.target.value) || 1)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0] disabled:bg-slate-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Tu Markup / Ganancia (%)
          </label>
          <input
            type="number"
            min="0"
            max="300"
            step="0.5"
            value={sellerMarkupPct}
            onChange={e => setSellerMarkupPct(parseFloat(e.target.value) || 0)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-[#112240] outline-none focus:border-[#00a3e0]"
          />
        </div>

        {isPrivileged && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-800">
              Markup Referencia (%) <span className="text-[10px] font-normal">(Interno)</span>
            </label>
            <input
              type="number"
              min="0"
              max="300"
              step="0.5"
              value={referenceMarkupPct}
              onChange={e => setReferenceMarkupPct(parseFloat(e.target.value) || 0)}
              className="w-full rounded-lg border border-purple-300 bg-purple-50/50 px-3 py-2 text-sm font-semibold text-purple-900 outline-none focus:border-purple-500"
            />
          </div>
        )}
      </div>

      {/* Carga rápida de ítems */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Buscador productos */}
        <div className="relative rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">
            Agregar Producto del Catálogo
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQ}
              onChange={e => setSearchQ(e.target.value)}
              placeholder="Código, descripción o marca..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-[#00a3e0]"
            />
          </div>
          {searchResults.length > 0 && (
            <div className="absolute right-4 left-4 z-20 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
              {searchResults.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductLine(p)}
                  className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-sky-50"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold text-[#112240]">
                      {p.codigo}
                      {p.isPriceStale && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          ⚠ {p.priceAgeDays}d
                        </span>
                      )}
                    </div>
                    <div className="truncate text-slate-600">{p.descripcion}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.marca || '-'} • Stock: {p.stockTotal} • IVA {p.iva}%
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold text-slate-800">
                      {formatMoney(p.precioReferenciaUsd, 'USD')}
                    </div>
                    {isPrivileged && p.costoBaseUsd !== undefined && (
                      <div className="text-[10px] text-slate-400">
                        Costo: {formatMoney(p.costoBaseUsd, 'USD')}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Kits 1 clic */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
            <Layers className="h-3.5 w-3.5" /> Kits Estandarizados
          </div>
          <select
            defaultValue=""
            onChange={e => {
              const kit = kits.find(k => k.id === Number(e.target.value));
              if (kit) addKitLines(kit);
              e.target.value = '';
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="">-- Elegir Kit para agregar --</option>
            {kits.map(k => (
              <option key={k.id} value={k.id}>
                {k.nombre} ({formatMoney(k.totalReferenciaUsd, 'USD')})
              </option>
            ))}
          </select>
        </div>

        {/* Servicios tabulados */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 text-xs font-semibold uppercase text-slate-500">
            Servicios Tabulados IOTEC
          </div>
          <select
            defaultValue=""
            onChange={e => {
              const srv = services.find(s => s.id === Number(e.target.value));
              if (srv) addServiceLine(srv);
              e.target.value = '';
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#00a3e0]"
          >
            <option value="">-- Elegir Servicio para agregar --</option>
            {services.map(s => (
              <option key={s.id} value={s.id}>
                {s.descripcion} ({formatMoney(s.precioReferenciaUsd, 'USD')} / {s.unidad})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Extra manual + Pegado desde Excel */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase text-slate-500">
            Agregar Extra / Ferretería / Cableado
          </div>
          <button
            type="button"
            onClick={() => setShowPasteModal(true)}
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
            onChange={e => setExtraDesc(e.target.value)}
            placeholder="Descripción (ej. Cable UTP Cat6 100m)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none sm:col-span-3"
          />
          <input
            type="number"
            min="0"
            step="0.01"
            value={extraPrice}
            onChange={e => setExtraPrice(e.target.value)}
            placeholder={isPrivileged ? 'Costo base USD' : 'Precio ref. USD'}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
          />
          <input
            type="number"
            min="1"
            value={extraQty}
            onChange={e => setExtraQty(e.target.value)}
            placeholder="Cant."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
          />
          <button
            type="button"
            onClick={addExtraLine}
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
                onChange={e => setExtraSaveToCatalog(e.target.checked)}
              />
              Guardar también este ítem en el Catálogo (sin cargar Excel)
            </label>

            {extraSaveToCatalog && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <SupplierSelect
                  value={extraProvider}
                  onChange={setExtraProvider}
                />
                <input
                  type="text"
                  value={extraCode}
                  onChange={e => setExtraCode(e.target.value)}
                  placeholder="Código (opcional, auto si vacío)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={extraBrand}
                  onChange={e => setExtraBrand(e.target.value)}
                  placeholder="Marca (opcional)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <select
                  value={extraIva}
                  onChange={e => setExtraIva(e.target.value)}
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

      {/* Tabla de ítems */}
      <datalist id="option-group-suggestions">
        <option value="Equipamiento Base – Opción 2" />
        <option value="Equipamiento Adicional – Primer Anillo" />
        <option value="Opción 1 – Solución Integral" />
        <option value="Opción 2 – Solución Base" />
        <option value="Opcional" />
      </datalist>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Código</th>
                <th className="px-3 py-3">Descripción</th>
                <th className="px-3 py-3">Opción / Grupo</th>
                {isPrivileged && <th className="px-3 py-3 text-center">Ref %</th>}
                <th className="px-3 py-3 text-right">Ref. USD</th>
                <th className="px-3 py-3 text-right">P. Unit ({currency})</th>
                <th className="px-3 py-3 text-center">Desc %</th>
                <th className="px-3 py-3 text-center">IVA %</th>
                <th className="px-3 py-3 text-center">Cant.</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {computed.detailed.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Todavía no hay ítems. Buscá un producto, cargá un kit o agregá un servicio.
                  </td>
                </tr>
              )}
              {computed.detailed.map(line => (
                <tr key={line.localId} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5 text-xs font-semibold text-slate-600">{line.codigo}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-slate-800">{line.descripcion}</div>
                    <div className="text-[11px] text-slate-400">
                      {line.itemType} {line.marca ? `• ${line.marca}` : ''}
                      {line.isPriceStale && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          ⚠ Precio &gt;{line.priceAgeDays}d
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      list="option-group-suggestions"
                      value={line.optionGroup ?? ''}
                      onChange={e => updateLine(line.localId, { optionGroup: e.target.value })}
                      placeholder="Ej. Equipamiento Base"
                      className="w-36 rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </td>
                  {isPrivileged && (
                    <td className="px-3 py-2.5 text-center">
                      <input
                        type="number"
                        min="0"
                        max="300"
                        step="0.5"
                        placeholder={String(referenceMarkupPct)}
                        value={line.referenceMarkupPct ?? ''}
                        onChange={e => {
                          const raw = e.target.value;
                          updateLine(line.localId, {
                            referenceMarkupPct: raw === '' ? null : parseFloat(raw) || 0,
                          });
                        }}
                        className="w-16 rounded border border-purple-200 bg-purple-50/40 px-1.5 py-1 text-center text-xs text-purple-900"
                      />
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-right text-xs text-slate-600">
                    {line.itemType === 'PRODUCT' ? (
                      formatMoney(line.precioReferenciaUsd, 'USD')
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.precioReferenciaUsd}
                        onChange={e => {
                          const v = parseFloat(e.target.value) || 0;
                          const refPct = config?.referenceMarkupPct ?? 30;
                          updateLine(line.localId, {
                            precioReferenciaUsd: v,
                            ...(isPrivileged ? { costoBaseUsd: round2(v / (1 + refPct / 100)) } : {}),
                          });
                        }}
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                      />
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                    {formatMoney(line.unitPrice, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={line.descuentoPct}
                      onChange={e =>
                        updateLine(line.localId, { descuentoPct: parseFloat(e.target.value) || 0 })
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-center text-xs"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <select
                      value={line.ivaPct}
                      onChange={e =>
                        updateLine(line.localId, { ivaPct: parseFloat(e.target.value) })
                      }
                      className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                    >
                      <option value={21}>21%</option>
                      <option value={10.5}>10.5%</option>
                      <option value={0}>0%</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min="1"
                      value={line.cantidad}
                      onChange={e =>
                        updateLine(line.localId, {
                          cantidad: Math.max(parseInt(e.target.value, 10) || 1, 1),
                        })
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-center text-xs"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[#112240]">
                    {formatMoney(line.lineTotal, currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => removeLine(line.localId)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totales */}
        <div className="flex flex-col justify-between gap-4 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
          {isPrivileged ? (
            <div className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
              <span className="font-semibold">Métricas internas:</span> Costo real{' '}
              <strong>{formatMoney(computed.totalCostoUsd, 'USD')}</strong> • Referencia{' '}
              <strong>{formatMoney(computed.totalRefUsd, 'USD')}</strong>
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              ⚠ Precios sujetos a disponibilidad y stock de distribuidores.
            </div>
          )}

          <div className="min-w-[240px] space-y-1 text-right text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span>{formatMoney(computed.subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>IVA:</span>
              <span>{formatMoney(computed.totalIva, currency)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-bold text-[#112240]">
              <span>TOTAL:</span>
              <span>{formatMoney(computed.total, currency)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Esqueleto Propuesta Técnica y Comercial (Carta Oferta IOTEK) */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-[#071A2B]">
              Esqueleto de Propuesta Técnica y Comercial (Carta Oferta)
            </h2>
            <p className="text-xs text-[#5F717E]">
              Completá los datos técnicos y cargá la plantilla oficial de IOTEK SOLUCIONES S.A. para editar cada condición antes de imprimir.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGenerateOfferLetter}
              disabled={generatingOffer || !config?.aiAvailable}
              title={
                config?.aiAvailable
                  ? 'Generar Carta de Oferta comercial con Groq usando los datos del presupuesto'
                  : 'Configurá LLM_BASE_URL, LLM_API_KEY y LLM_MODEL en .env'
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#071A2B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0C3A5E] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 text-[#29A8DC]" />
              {generatingOffer ? 'Generando con IA...' : 'Generar Carta de Oferta con IA'}
            </button>
            <button
              type="button"
              onClick={handleBuildProposalTemplate}
              disabled={buildingTemplate}
              className="inline-flex items-center gap-2 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f95c7] disabled:opacity-60"
            >
              <FileText className="h-4 w-4" />
              {buildingTemplate
                ? 'Cargando...'
                : proposalData
                  ? 'Regenerar 8 Condiciones'
                  : 'Plantilla 8 Condiciones'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Contexto / Necesidad del cliente
            </label>
            <textarea
              rows={3}
              value={projectDescription}
              onChange={e => setProjectDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Solución técnica propuesta
            </label>
            <textarea
              rows={3}
              value={solution}
              onChange={e => setSolution(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Alcances (qué incluye)
            </label>
            <textarea
              rows={3}
              value={scope}
              onChange={e => setScope(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Fuera de alcances / Opcionales
            </label>
            <textarea
              rows={3}
              value={outOfScope}
              onChange={e => setOutOfScope(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-[#29A8DC]"
            />
          </div>
        </div>

        {/* Carta de Oferta generada por IA (editable, persistida y exportable a .doc) */}
        <div className="space-y-2 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wide text-[#0C3A5E]">
              Carta de Oferta (Markdown / Texto editable — se guarda en el presupuesto)
            </label>
            <div className="flex flex-wrap gap-2">
              {offerLetter.trim() && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(offerLetter);
                      showToast('Carta de Oferta copiada al portapapeles');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copiar texto
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadDoc}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#0C3A5E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0C3A5E] hover:bg-[#F3F6F8]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#29A8DC]" /> Descargar .doc (Word)
                  </button>
                </>
              )}
            </div>
          </div>
          <textarea
            rows={10}
            value={offerLetter}
            onChange={e => setOfferLetter(e.target.value)}
            placeholder="Presioná 'Generar Carta de Oferta con IA' para redactarla a partir de los objetivos, alcances e ítems cargados, o escribila manualmente..."
            className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs leading-relaxed outline-none focus:border-[#29A8DC]"
          />
        </div>

        {proposalData && (
          <div className="space-y-4 border-t border-slate-200 pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Título de la Carta Oferta
                </label>
                <input
                  type="text"
                  value={proposalData.tituloCarta}
                  onChange={e => updateProposalField('tituloCarta', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Lugar y Fecha
                </label>
                <input
                  type="text"
                  value={proposalData.lugarFecha}
                  onChange={e => updateProposalField('lugarFecha', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                Introducción Formal
              </label>
              <textarea
                rows={3}
                value={proposalData.introduccion}
                onChange={e => updateProposalField('introduccion', e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Primera: Definiciones y Antecedentes
                </label>
                <textarea
                  rows={4}
                  value={proposalData.condicion1Definiciones}
                  onChange={e => updateProposalField('condicion1Definiciones', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Segunda: Objeto de la Oferta
                </label>
                <textarea
                  rows={4}
                  value={proposalData.condicion2Objeto}
                  onChange={e => updateProposalField('condicion2Objeto', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Tercera: Alcances Opcionales
                </label>
                <textarea
                  rows={3}
                  value={proposalData.condicion3Opcionales}
                  onChange={e => updateProposalField('condicion3Opcionales', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Cuarta: Declaraciones de la Oferente
                </label>
                <textarea
                  rows={3}
                  value={proposalData.condicion4Declaraciones}
                  onChange={e => updateProposalField('condicion4Declaraciones', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Quinta: Facilidades a Cargo del Cliente
                </label>
                <textarea
                  rows={4}
                  value={proposalData.condicion5RequisitosCliente}
                  onChange={e => updateProposalField('condicion5RequisitosCliente', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Sexta: Plazos y Modalidad de Ejecución
                </label>
                <textarea
                  rows={4}
                  value={proposalData.condicion6PlazosModalidad}
                  onChange={e => updateProposalField('condicion6PlazosModalidad', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Séptima: Nota del Cuadro Económico
                </label>
                <textarea
                  rows={3}
                  value={proposalData.condicion7NotaEconomica}
                  onChange={e => updateProposalField('condicion7NotaEconomica', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0C3A5E]">
                  Condición Octava: Facturación, Pago y Validez
                </label>
                <textarea
                  rows={3}
                  value={proposalData.condicion8FacturacionPago}
                  onChange={e => updateProposalField('condicion8FacturacionPago', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal cliente rápido */}
      {showClientModal && (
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
              onChange={e => setNewClientName(e.target.value)}
              placeholder="Nombre / Razón Social *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={newClientCuit}
              onChange={e => setNewClientCuit(e.target.value)}
              placeholder="CUIT"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="email"
              value={newClientEmail}
              onChange={e => setNewClientEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={newClientPhone}
              onChange={e => setNewClientPhone(e.target.value)}
              placeholder="Teléfono"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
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
      )}
      {showPasteModal && (
        <ExcelPasteModal
          isPrivileged={isPrivileged}
          referenceMarkupPct={referenceMarkupPct}
          knownProviders={knownProviders}
          onClose={() => setShowPasteModal(false)}
          onConfirm={handlePastedLines}
        />
      )}
    </div>
  );
}
