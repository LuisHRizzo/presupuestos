import { api, apiFetch } from './api';

export async function uploadFinanceAttachment(
  kind: 'invoices' | 'expenses',
  id: number,
  file: File,
) {
  const form = new FormData();
  form.append('file', file);
  return api.post(`/api/${kind}/${id}/attachment`, form);
}

export async function openFinanceAttachment(kind: 'invoices' | 'expenses', id: number) {
  const blob = await apiFetch<Blob>(`/api/${kind}/${id}/attachment`);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function uploadDeliveryNoteAttachment(noteId: number, file: File) {
  const form = new FormData();
  form.append('file', file);
  return api.post(`/api/delivery-notes/${noteId}/attachment`, form);
}

export async function openDeliveryNoteAttachment(noteId: number) {
  const blob = await apiFetch<Blob>(`/api/delivery-notes/${noteId}/attachment`);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
