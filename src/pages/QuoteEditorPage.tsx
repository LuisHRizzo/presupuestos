import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ExcelPasteModal, type PastedQuoteLine } from '../components/ExcelPasteModal';
import { QuoteHeaderBar } from '../components/quoteEditor/QuoteHeaderBar';
import { QuoteCommercialCard } from '../components/quoteEditor/QuoteCommercialCard';
import { QuoteItemAdderPanel } from '../components/quoteEditor/QuoteItemAdderPanel';
import { QuoteItemsTable } from '../components/quoteEditor/QuoteItemsTable';
import { QuoteProposalSection } from '../components/quoteEditor/QuoteProposalSection';
import { QuoteBudgetSection } from '../components/quoteEditor/QuoteBudgetSection';
import { QuoteQuickClientModal } from '../components/quoteEditor/QuoteQuickClientModal';
import { computeQuotePreview, type DraftLine } from '../components/quoteEditor/types';
import {
  buildBudgetPreviewQuote,
  buildQuotePayload,
  createKitDraftLines,
  createPastedDraftLines,
  createProductDraftLine,
  createServiceDraftLine,
  mapQuoteItemsToDraftLines,
} from '../components/quoteEditor/quoteHelpers';
import { downloadBudgetDoc } from '../lib/budgetDocExport';
import {
  saveQuoteRequest,
  toggleManagerApproveRequest,
} from '../components/quoteEditor/quoteApiActions';
import { useQuoteCatalogs } from '../components/quoteEditor/useQuoteCatalogs';
import { useQuoteProposal } from '../components/quoteEditor/useQuoteProposal';
import type { Currency, Kit, Product, Quote, QuoteDocumentType, SaleMode } from '../types';

export function QuoteEditorPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, config, isPrivileged } = useAuth();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const { clients, setClients, services, kits, knownProviders, setKnownProviders, owners } =
    useQuoteCatalogs(isPrivileged);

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
  const [ownerUserId, setOwnerUserId] = useState<number | ''>(() => user?.id ?? '');
  const [documentType, setDocumentType] = useState<QuoteDocumentType>('PRESUPUESTO');
  const [combineOptionTotals, setCombineOptionTotals] = useState(false);
  const [selectedOptionGroup, setSelectedOptionGroup] = useState<string>('');
  const [modalidad, setModalidad] = useState<SaleMode>('IOTEC');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [exchangeRate, setExchangeRate] = useState<number>(config?.defaultUsdRate ?? 1200);
  const [referenceMarkupPct, setReferenceMarkupPct] = useState<number>(
    config?.referenceMarkupPct ?? 30,
  );
  const [sellerMarkupPct, setSellerMarkupPct] = useState<number>(user?.defaultMarkupPct ?? 0);
  const [projectName, setProjectName] = useState(() =>
    isEdit ? '' : searchParams.get('projectName') || '',
  );
  const [lines, setLines] = useState<DraftLine[]>([]);

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const computed = useMemo(
    () =>
      computeQuotePreview({
        lines,
        currency,
        exchangeRate,
        sellerMarkupPct,
        referenceMarkupPct,
        isPrivileged,
      }),
    [lines, currency, exchangeRate, sellerMarkupPct, referenceMarkupPct, isPrivileged],
  );

  const handleSaveRef = useRef<() => Promise<Quote | null>>(async () => null);

  const proposal = useQuoteProposal({
    id,
    numero,
    modalidad,
    currency,
    projectName,
    combineOptionTotals,
    clients,
    clientId,
    computed,
    companyName: config?.companyName,
    companyCuit: config?.companyCuit,
    handleSave: () => handleSaveRef.current(),
    setError,
    showToast,
  });

  const optionGroups = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const l of lines) {
      const g = l.optionGroup?.trim();
      if (g && !seen.has(g)) {
        seen.add(g);
        list.push(g);
      }
    }
    return list;
  }, [lines]);

  const hasMultiGroups = optionGroups.length > 1;

  const previewQuote = useMemo(() => {
    const selectedClient = clients.find((c) => c.id === Number(clientId)) || null;
    const ownerObj = owners.find((o) => o.id === Number(ownerUserId));
    return buildBudgetPreviewQuote({
      numero,
      modalidad,
      currency,
      exchangeRate,
      projectName,
      projectDescription: proposal.projectDescription,
      objectives: proposal.objectives,
      solution: proposal.solution,
      scope: proposal.scope,
      outOfScope: proposal.outOfScope,
      paymentTerms: proposal.paymentTerms,
      deliveryTime: proposal.deliveryTime,
      warrantyTerms: proposal.warrantyTerms,
      combineOptionTotals,
      notes: proposal.notes,
      validUntil: proposal.validUntil,
      selectedClient,
      agente: ownerObj
        ? { nombre: ownerObj.nombre, email: ownerObj.email }
        : user
          ? { nombre: user.nombre, email: user.email }
          : null,
      company: {
        companyName: config?.companyName || 'IOTEK SOLUCIONES S.A.',
        companyTagline:
          config?.companyTagline || 'Soluciones en Seguridad, Control de Accesos y Domótica',
        companyCuit: config?.companyCuit || '30-71830403-9',
        companyAddress:
          config?.companyAddress || 'Ciudad Autónoma de Buenos Aires, República Argentina',
      },
      computed,
    });
  }, [
    numero,
    modalidad,
    currency,
    exchangeRate,
    projectName,
    proposal.projectDescription,
    proposal.objectives,
    proposal.solution,
    proposal.scope,
    proposal.outOfScope,
    proposal.paymentTerms,
    proposal.deliveryTime,
    proposal.warrantyTerms,
    combineOptionTotals,
    proposal.notes,
    proposal.validUntil,
    clients,
    clientId,
    owners,
    ownerUserId,
    user,
    config,
    computed,
  ]);

  const hydrateRef = useRef(proposal.hydrateFromQuote);
  hydrateRef.current = proposal.hydrateFromQuote;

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
        setOwnerUserId(q.userId ?? '');
        setDocumentType(q.documentType ?? 'PRESUPUESTO');
        setCombineOptionTotals(Boolean(q.combineOptionTotals));
        setSelectedOptionGroup(q.selectedOptionGroup ?? '');
        setModalidad(q.modalidad);
        setCurrency(q.currency);
        setExchangeRate(q.exchangeRate > 1 ? q.exchangeRate : (config?.defaultUsdRate ?? 1200));
        if (q.referenceMarkupPct !== undefined) setReferenceMarkupPct(q.referenceMarkupPct);
        setSellerMarkupPct(q.sellerMarkupPct);
        setProjectName(q.projectName ?? '');
        hydrateRef.current(q);
        setLines(mapQuoteItemsToDraftLines(q));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error cargando presupuesto');
      } finally {
        setLoading(false);
      }
    };
    loadQuote();
  }, [id, config?.defaultUsdRate]);

  const handleSave = async (): Promise<Quote | null> => {
    if (lines.length === 0) {
      setError('Agregá al menos un ítem al presupuesto.');
      return null;
    }
    setError('');
    setSaving(true);
    try {
      const payload = buildQuotePayload({
        clientId,
        opportunityId,
        ownerUserId,
        documentType,
        modalidad,
        currency,
        exchangeRate,
        isPrivileged,
        referenceMarkupPct,
        sellerMarkupPct,
        projectName,
        projectDescription: proposal.projectDescription,
        objectives: proposal.objectives,
        scope: proposal.scope,
        outOfScope: proposal.outOfScope,
        solution: proposal.solution,
        paymentTerms: proposal.paymentTerms,
        deliveryTime: proposal.deliveryTime,
        warrantyTerms: proposal.warrantyTerms,
        combineOptionTotals,
        selectedOptionGroup: selectedOptionGroup.trim() || null,
        validUntil: proposal.validUntil,
        proposalData: proposal.proposalData,
        offerLetter: proposal.offerLetter,
        notes: proposal.notes,
        lines,
      });
      const saved = await saveQuoteRequest({ id, isEdit, payload });
      setNumero(saved.numero);
      setShareToken(saved.shareToken);
      showToast(`Presupuesto ${saved.numero} guardado`);
      if (!isEdit) navigate(`/quotes/${saved.id}`, { replace: true });
      return saved;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar');
      return null;
    } finally {
      setSaving(false);
    }
  };
  handleSaveRef.current = handleSave;

  const handleToggleManagerApprove = async () => {
    if (!id) return;
    setApprovingManager(true);
    try {
      const res = await toggleManagerApproveRequest(id, !managerApproved);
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
  };

  const addProductLine = (p: Product) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.itemType === 'PRODUCT' && l.productId === p.id);
      if (existing) {
        return prev.map((l) =>
          l.localId === existing.localId ? { ...l, cantidad: l.cantidad + 1 } : l,
        );
      }
      return [...prev, createProductDraftLine(p)];
    });
  };

  const addKitLines = (kit: Kit) => {
    const newLines = createKitDraftLines(kit);
    setLines((prev) => [...prev, ...newLines]);
    showToast(`Kit "${kit.nombre}" agregado (${newLines.length} ítems)`);
  };

  const handlePastedLines = (pasted: PastedQuoteLine[]) => {
    const newLines = createPastedDraftLines(pasted);
    setLines((prev) => [...prev, ...newLines]);
    setShowPasteModal(false);
    showToast(`${newLines.length} ítems agregados desde Excel`);
  };

  const updateLine = (localId: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.localId === localId ? { ...l, ...patch } : l)));
  };

  const removeLine = (localId: string) => {
    setLines((prev) => prev.filter((l) => l.localId !== localId));
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Cargando presupuesto...</div>;
  }

  return (
    <div className="space-y-6">
      <QuoteHeaderBar
        isEdit={isEdit}
        numero={numero}
        isPrivileged={isPrivileged}
        defaultReferenceMarkupPct={config?.referenceMarkupPct ?? 30}
        opportunityId={opportunityId}
        opportunityTitle={opportunityTitle}
        managerApproved={managerApproved}
        managerApprovedByName={managerApprovedByName}
        approvingManager={approvingManager}
        shareToken={shareToken}
        saving={saving}
        toast={toast}
        error={error}
        onBack={() => navigate('/quotes')}
        onCopyShareLink={async () => {
          await navigator.clipboard.writeText(`${window.location.origin}/p/${shareToken}`);
          showToast('Link público copiado al portapapeles');
        }}
        onToggleManagerApprove={handleToggleManagerApprove}
        onSave={handleSave}
      />

      <QuoteCommercialCard
        projectName={projectName}
        onChangeProjectName={setProjectName}
        clientId={clientId}
        clients={clients}
        onChangeClientId={setClientId}
        onOpenQuickClient={() => setShowClientModal(true)}
        documentType={documentType}
        onChangeDocumentType={setDocumentType}
        modalidad={modalidad}
        onChangeModalidad={setModalidad}
        currency={currency}
        onChangeCurrency={setCurrency}
        exchangeRate={exchangeRate}
        onChangeExchangeRate={setExchangeRate}
        sellerMarkupPct={sellerMarkupPct}
        onChangeSellerMarkupPct={setSellerMarkupPct}
        isPrivileged={isPrivileged}
        referenceMarkupPct={referenceMarkupPct}
        onChangeReferenceMarkupPct={setReferenceMarkupPct}
        ownerUserId={ownerUserId}
        owners={owners}
        onChangeOwnerUserId={setOwnerUserId}
      />

      <QuoteItemAdderPanel
        isPrivileged={isPrivileged}
        referenceMarkupPct={referenceMarkupPct}
        kits={kits}
        services={services}
        onAddProduct={addProductLine}
        onAddKit={addKitLines}
        onAddService={(s) => setLines((prev) => [...prev, createServiceDraftLine(s)])}
        onAddExtraLine={(line) =>
          setLines((prev) => {
            if (line.itemType === 'PRODUCT' && line.productId) {
              const existingIdx = prev.findIndex(
                (l) => l.itemType === 'PRODUCT' && l.productId === line.productId,
              );
              if (existingIdx >= 0) {
                return prev.map((l, idx) =>
                  idx === existingIdx
                    ? {
                        ...l,
                        descripcion: line.descripcion,
                        marca: line.marca,
                        costoBaseUsd: line.costoBaseUsd,
                        precioReferenciaUsd: line.precioReferenciaUsd,
                        ivaPct: line.ivaPct,
                        cantidad: line.cantidad,
                      }
                    : l,
                );
              }
            }
            return [...prev, line];
          })
        }
        onProviderAdded={(provider) =>
          setKnownProviders((prev) => (prev.includes(provider) ? prev : [...prev, provider]))
        }
        onOpenPasteModal={() => setShowPasteModal(true)}
        onToast={showToast}
        onError={setError}
      />

      <QuoteItemsTable
        computed={computed}
        currency={currency}
        isPrivileged={isPrivileged}
        referenceMarkupPct={referenceMarkupPct}
        defaultConfigRefPct={config?.referenceMarkupPct ?? 30}
        onUpdateLine={updateLine}
        onRemoveLine={removeLine}
      />

      {documentType === 'PRESUPUESTO' ? (
        <QuoteBudgetSection
          aiAvailable={Boolean(config?.aiAvailable)}
          generatingBudget={proposal.generatingBudget}
          modalidad={modalidad}
          projectDescription={proposal.projectDescription}
          onChangeProjectDescription={proposal.setProjectDescription}
          objectives={proposal.objectives}
          onChangeObjectives={proposal.setObjectives}
          solution={proposal.solution}
          onChangeSolution={proposal.setSolution}
          scope={proposal.scope}
          onChangeScope={proposal.setScope}
          outOfScope={proposal.outOfScope}
          onChangeOutOfScope={proposal.setOutOfScope}
          validUntil={proposal.validUntil}
          onChangeValidUntil={proposal.setValidUntil}
          paymentTerms={proposal.paymentTerms}
          onChangePaymentTerms={proposal.setPaymentTerms}
          deliveryTime={proposal.deliveryTime}
          onChangeDeliveryTime={proposal.setDeliveryTime}
          warrantyTerms={proposal.warrantyTerms}
          onChangeWarrantyTerms={proposal.setWarrantyTerms}
          notes={proposal.notes}
          onChangeNotes={proposal.setNotes}
          hasMultiGroups={hasMultiGroups}
          optionGroups={optionGroups}
          combineOptionTotals={combineOptionTotals}
          onChangeCombineOptionTotals={setCombineOptionTotals}
          selectedOptionGroup={selectedOptionGroup}
          onChangeSelectedOptionGroup={setSelectedOptionGroup}
          previewQuote={previewQuote}
          onGenerateBudgetContent={proposal.handleGenerateBudgetContent}
          onDownloadBudgetDoc={() => downloadBudgetDoc(previewQuote)}
        />
      ) : (
        <QuoteProposalSection
          aiAvailable={Boolean(config?.aiAvailable)}
          generatingOffer={proposal.generatingOffer}
          buildingTemplate={proposal.buildingTemplate}
          projectDescription={proposal.projectDescription}
          onChangeProjectDescription={proposal.setProjectDescription}
          solution={proposal.solution}
          onChangeSolution={proposal.setSolution}
          scope={proposal.scope}
          onChangeScope={proposal.setScope}
          outOfScope={proposal.outOfScope}
          onChangeOutOfScope={proposal.setOutOfScope}
          offerLetter={proposal.offerLetter}
          onChangeOfferLetter={proposal.setOfferLetter}
          proposalData={proposal.proposalData}
          onUpdateProposalField={(field, value) =>
            proposal.setProposalData((prev) => (prev ? { ...prev, [field]: value } : prev))
          }
          onGenerateOfferLetter={proposal.handleGenerateOfferLetter}
          onBuildProposalTemplate={proposal.handleBuildProposalTemplate}
          onDownloadDoc={proposal.handleDownloadDoc}
          onCopyOfferLetter={async () => {
            await navigator.clipboard.writeText(proposal.offerLetter);
            showToast('Carta de Oferta copiada al portapapeles');
          }}
        />
      )}

      <QuoteQuickClientModal
        open={showClientModal}
        onClose={() => setShowClientModal(false)}
        onCreated={(created) => {
          setClients((prev) => [created, ...prev]);
          setClientId(created.id);
          setShowClientModal(false);
          showToast(`Cliente "${created.nombre}" creado`);
        }}
      />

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
