import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileText, X } from 'lucide-react';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import type { Client, Currency, Opportunity, PaginatedResponse, Role } from '../../types';
import { NewDealClientStep } from './NewDealClientStep';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated?: (opportunityId: number) => void;
}

interface OwnerUser {
  id: number;
  nombre: string;
  role: Role;
}

const SOURCES = [
  'Cliente actual',
  'Referido',
  'Web / Formulario',
  'WhatsApp / Redes',
  'Licitación / Compulsa',
  'Otro',
];

function defaultFollowUpDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d.toISOString().slice(0, 10);
}

export function NewDealWizardModal({ open, onClose, onCreated }: Props) {
  const navigate = useNavigate();
  const { isPrivileged } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [clients, setClients] = useState<Client[]>([]);
  const [owners, setOwners] = useState<OwnerUser[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [clientId, setClientId] = useState<number | ''>('');
  const [contactId, setContactId] = useState<number | ''>('');

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [source, setSource] = useState('');
  const [followUp, setFollowUp] = useState(defaultFollowUpDate);
  const [ownerId, setOwnerId] = useState<number | ''>('');

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    setClientId('');
    setContactId('');
    setTitle('');
    setAmount('');
    setCurrency('USD');
    setSource('');
    setFollowUp(defaultFollowUpDate());
    setOwnerId('');

    Promise.all([
      api.get<PaginatedResponse<Client>>('/api/clients?pageSize=100'),
      isPrivileged ? api.get<OwnerUser[]>('/api/opportunities/owners') : Promise.resolve([]),
    ])
      .then(([cRes, oRes]) => {
        setClients(cRes.items);
        setOwners(oRes);
      })
      .catch(() => {});
  }, [open, isPrivileged]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) || null,
    [clients, clientId],
  );

  if (!open) return null;

  const handleSubmit = async (goToQuote: boolean) => {
    if (!clientId || !title.trim()) return;
    setSaving(true);
    setError('');
    try {
      const created = await api.post<Opportunity>('/api/opportunities', {
        title: title.trim(),
        clientId,
        contactId: contactId || null,
        ownerId: isPrivileged && ownerId ? ownerId : undefined,
        stage: 'LEAD',
        estimatedAmount: Number(amount) || 0,
        currency,
        source: source || null,
        nextFollowUpAt: followUp || null,
      });
      onClose();
      if (goToQuote) {
        navigate(
          `/quotes/new?opportunityId=${created.id}&clientId=${clientId}&projectName=${encodeURIComponent(
            title.trim(),
          )}`,
        );
      } else {
        onCreated?.(created.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando negocio');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#112240]">Nuevo Negocio</h2>
            <p className="text-xs text-slate-400">Paso {step} de 3</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex gap-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-[#29A8DC]' : 'bg-slate-100'}`}
            />
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>
        )}

        {step === 1 && (
          <NewDealClientStep
            clients={clients}
            clientId={clientId}
            contactId={contactId}
            selectedClient={selectedClient}
            onSelectClient={(id) => {
              setClientId(id);
              setContactId('');
            }}
            onSelectContact={setContactId}
            onClientCreated={(created) => {
              setClients((prev) => [created, ...prev]);
              setClientId(created.id);
              setContactId('');
            }}
            onError={setError}
            onNext={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <div className="mt-4 space-y-3">
            <h3 className="text-sm font-bold text-[#112240]">2. ¿Qué trabajo necesitan?</h3>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Nombre del negocio / obra *
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Cámaras + Control de accesos depósito"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Monto estimado (opcional)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Moneda</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="USD">USD</option>
                  <option value="ARS">ARS</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Próximo seguimiento
                </label>
                <input
                  type="date"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Origen</label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Opcional...</option>
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isPrivileged && owners.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Responsable comercial
                </label>
                <select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Asignarme a mí</option>
                  {owners.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600"
              >
                <ArrowLeft className="h-4 w-4" />
                Atrás
              </button>
              <button
                type="button"
                disabled={!title.trim()}
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#29A8DC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2295c4] disabled:opacity-40"
              >
                Siguiente
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-4 space-y-4">
            <h3 className="text-sm font-bold text-[#112240]">3. ¿Cómo querés seguir?</h3>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="font-bold text-[#112240]">{title}</div>
              <div className="mt-1 text-xs text-slate-600">
                Cliente: <span className="font-semibold">{selectedClient?.nombre}</span>
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Estimado:{' '}
                <span className="font-semibold">{formatMoney(Number(amount) || 0, currency)}</span>
                {followUp ? ` · Seguimiento: ${followUp}` : ''}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-[#112240]"
              >
                <div className="text-sm font-bold text-[#112240]">Guardar en Embudo</div>
                <div className="text-[11px] text-slate-500">
                  Queda como Lead para hacer seguimiento después.
                </div>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit(true)}
                className="rounded-xl bg-[#29A8DC] px-4 py-3 text-left text-white transition hover:bg-[#2295c4]"
              >
                <div className="flex items-center gap-1.5 text-sm font-bold">
                  <FileText className="h-4 w-4" />
                  Ir a Presupuestar
                </div>
                <div className="text-[11px] text-sky-100">
                  Crea el negocio y abre el cotizador prellenado.
                </div>
              </button>
            </div>

            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver a editar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
