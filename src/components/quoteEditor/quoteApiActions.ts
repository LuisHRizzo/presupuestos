import { api } from '../../lib/api';
import type { Client, Currency, ProposalData, Quote, SaleMode } from '../../types';
import { buildOfferLetterPayload, buildQuotePayload } from './quoteHelpers';
import type { ComputedQuotePreview } from './types';

export async function saveQuoteRequest({
  id,
  isEdit,
  payload,
}: {
  id?: string;
  isEdit: boolean;
  payload: ReturnType<typeof buildQuotePayload>;
}): Promise<Quote> {
  return isEdit
    ? api.put<Quote>(`/api/quotes/${id}`, payload)
    : api.post<Quote>('/api/quotes', payload);
}

export async function toggleManagerApproveRequest(id: string, nextApproved: boolean) {
  return api.post<Quote>(`/api/quotes/${id}/manager-approve`, { approved: nextApproved });
}

export async function buildProposalTemplateRequest(targetId: string) {
  return api.post<{ proposalData: ProposalData }>(`/api/quotes/${targetId}/proposal-template`);
}

export async function generateBudgetContentRequest({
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
}: {
  id?: string;
  numero: string;
  modalidad: SaleMode;
  currency: Currency;
  projectName: string;
  projectDescription: string;
  objectives: string;
  scope: string;
  outOfScope: string;
  solution: string;
  notes: string;
  combineOptionTotals: boolean;
  clients: Client[];
  clientId: number | '';
  computed: ComputedQuotePreview;
}) {
  const selectedClient = clients.find((c) => c.id === Number(clientId)) || null;
  return api.post<{
    projectDescription: string;
    objectives: string;
    solution: string;
    scope: string;
    outOfScope: string;
  }>(
    '/api/quotes/generate-budget-content',
    buildOfferLetterPayload({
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
      selectedClient,
      computed,
    }),
  );
}

export async function generateOfferLetterRequest({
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
}: {
  id?: string;
  numero: string;
  modalidad: SaleMode;
  currency: Currency;
  projectName: string;
  projectDescription: string;
  scope: string;
  outOfScope: string;
  solution: string;
  notes: string;
  clients: Client[];
  clientId: number | '';
  computed: ComputedQuotePreview;
}) {
  const selectedClient = clients.find((c) => c.id === Number(clientId)) || null;
  return api.post<{ offerLetter: string }>(
    '/api/quotes/generate-offer-letter',
    buildOfferLetterPayload({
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
      selectedClient,
      computed,
    }),
  );
}
