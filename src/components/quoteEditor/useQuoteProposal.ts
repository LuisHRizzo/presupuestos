import { useState } from 'react';
import type { Client, Currency, ProposalData, Quote, SaleMode } from '../../types';
import {
  buildProposalTemplateRequest,
  generateBudgetContentRequest,
  generateOfferLetterRequest,
} from './quoteApiActions';
import { exportQuoteOfferDoc } from './quoteHelpers';
import type { ComputedQuotePreview } from './types';

export function useQuoteProposal({
  id,
  numero,
  modalidad,
  currency,
  projectName,
  combineOptionTotals,
  clients,
  clientId,
  computed,
  companyName,
  companyCuit,
  handleSave,
  setError,
  showToast,
}: {
  id?: string;
  numero: string;
  modalidad: SaleMode;
  currency: Currency;
  projectName: string;
  combineOptionTotals: boolean;
  clients: Client[];
  clientId: number | '';
  computed: ComputedQuotePreview;
  companyName?: string;
  companyCuit?: string;
  handleSave: () => Promise<Quote | null>;
  setError: (msg: string) => void;
  showToast: (msg: string) => void;
}) {
  const [projectDescription, setProjectDescription] = useState('');
  const [objectives, setObjectives] = useState('');
  const [scope, setScope] = useState('');
  const [outOfScope, setOutOfScope] = useState('');
  const [solution, setSolution] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('');
  const [warrantyTerms, setWarrantyTerms] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [proposalData, setProposalData] = useState<ProposalData | null>(null);
  const [offerLetter, setOfferLetter] = useState('');
  const [notes, setNotes] = useState('');
  const [buildingTemplate, setBuildingTemplate] = useState(false);
  const [generatingOffer, setGeneratingOffer] = useState(false);
  const [generatingBudget, setGeneratingBudget] = useState(false);

  const hydrateFromQuote = (q: Quote) => {
    setProjectDescription(q.projectDescription ?? '');
    setObjectives(q.objectives ?? '');
    setScope(q.scope ?? '');
    setOutOfScope(q.outOfScope ?? '');
    setSolution(q.solution ?? '');
    setPaymentTerms(q.paymentTerms ?? '');
    setDeliveryTime(q.deliveryTime ?? '');
    setWarrantyTerms(q.warrantyTerms ?? '');
    setValidUntil(q.validUntil ? q.validUntil.slice(0, 10) : '');
    setProposalData(q.proposalData ?? null);
    setOfferLetter(q.offerLetter ?? '');
    setNotes(q.notes ?? '');
  };

  const handleBuildProposalTemplate = async () => {
    setError('');
    if (proposalData) {
      const ok = window.confirm(
        '¿Querés regenerar el esqueleto de la Carta Oferta? Esto reemplazará los textos actuales de las cláusulas.',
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
      const res = await buildProposalTemplateRequest(targetId);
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
      const res = await generateOfferLetterRequest({
        id,
        numero,
        modalidad,
        currency,
        projectName,
        projectDescription,
        scope,
        outOfScope,
        solution,
        notes,
        clients,
        clientId,
        computed,
      });
      setOfferLetter(res.offerLetter);
      showToast(
        id
          ? 'Carta de Oferta generada y guardada en la base de datos.'
          : 'Carta de Oferta generada. Guardá el presupuesto para persistirla.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error generando Carta de Oferta con IA');
    } finally {
      setGeneratingOffer(false);
    }
  };

  const handleGenerateBudgetContent = async () => {
    if (computed.detailed.length === 0) {
      setError('Agregá al menos un ítem al presupuesto antes de redactar el contenido con IA.');
      return;
    }
    setError('');
    setGeneratingBudget(true);
    try {
      const res = await generateBudgetContentRequest({
        id,
        numero,
        modalidad,
        currency,
        projectName,
        projectDescription,
        objectives,
        scope,
        outOfScope,
        solution,
        notes,
        combineOptionTotals,
        clients,
        clientId,
        computed,
      });
      if (res.projectDescription) setProjectDescription(res.projectDescription);
      if (res.objectives) setObjectives(res.objectives);
      if (res.solution) setSolution(res.solution);
      if (res.scope) setScope(res.scope);
      if (res.outOfScope) setOutOfScope(res.outOfScope);
      showToast('Propuesta redactada con IA. Podés editar cualquier sección antes de guardar.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error redactando contenido con IA');
    } finally {
      setGeneratingBudget(false);
    }
  };

  const handleDownloadDoc = () => {
    if (!offerLetter.trim()) return;
    exportQuoteOfferDoc({
      numero,
      projectName,
      companyName,
      companyCuit,
      selectedClient: clients.find((c) => c.id === Number(clientId)) || null,
      currency,
      computed,
      offerLetter,
    });
  };

  return {
    projectDescription,
    setProjectDescription,
    objectives,
    setObjectives,
    scope,
    setScope,
    outOfScope,
    setOutOfScope,
    solution,
    setSolution,
    paymentTerms,
    setPaymentTerms,
    deliveryTime,
    setDeliveryTime,
    warrantyTerms,
    setWarrantyTerms,
    validUntil,
    setValidUntil,
    proposalData,
    setProposalData,
    offerLetter,
    setOfferLetter,
    notes,
    setNotes,
    buildingTemplate,
    generatingOffer,
    generatingBudget,
    hydrateFromQuote,
    handleBuildProposalTemplate,
    handleGenerateBudgetContent,
    handleGenerateOfferLetter,
    handleDownloadDoc,
  };
}
