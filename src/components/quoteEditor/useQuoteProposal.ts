import { useState } from 'react';
import type { Client, Currency, ProposalData, Quote, SaleMode } from '../../types';
import { buildProposalTemplateRequest, generateOfferLetterRequest } from './quoteApiActions';
import { exportQuoteOfferDoc } from './quoteHelpers';
import type { ComputedQuotePreview } from './types';

export function useQuoteProposal({
  id,
  numero,
  modalidad,
  currency,
  projectName,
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
  const [scope, setScope] = useState('');
  const [outOfScope, setOutOfScope] = useState('');
  const [solution, setSolution] = useState('');
  const [proposalData, setProposalData] = useState<ProposalData | null>(null);
  const [offerLetter, setOfferLetter] = useState('');
  const [notes, setNotes] = useState('');
  const [buildingTemplate, setBuildingTemplate] = useState(false);
  const [generatingOffer, setGeneratingOffer] = useState(false);

  const hydrateFromQuote = (q: Quote) => {
    setProjectDescription(q.projectDescription ?? '');
    setScope(q.scope ?? '');
    setOutOfScope(q.outOfScope ?? '');
    setSolution(q.solution ?? '');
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
    scope,
    setScope,
    outOfScope,
    setOutOfScope,
    solution,
    setSolution,
    proposalData,
    setProposalData,
    offerLetter,
    setOfferLetter,
    notes,
    buildingTemplate,
    generatingOffer,
    hydrateFromQuote,
    handleBuildProposalTemplate,
    handleGenerateOfferLetter,
    handleDownloadDoc,
  };
}
