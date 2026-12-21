import React, { useEffect, useState } from 'react';
import { Plus, Check, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Supplier } from '../types';

interface SupplierSelectProps {
  value: string;
  onChange: (nombre: string) => void;
  suppliers?: Supplier[];
  onSupplierCreated?: (s: Supplier) => void;
  allowCreate?: boolean;
  placeholder?: string;
  className?: string;
}

export function SupplierSelect({
  value,
  onChange,
  suppliers: externalSuppliers,
  onSupplierCreated,
  allowCreate = true,
  placeholder = '-- Seleccionar proveedor --',
  className = '',
}: SupplierSelectProps) {
  const [internalSuppliers, setInternalSuppliers] = useState<Supplier[]>([]);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (externalSuppliers) return;
    api
      .get<Supplier[]>('/api/suppliers')
      .then(setInternalSuppliers)
      .catch(() => {});
  }, [externalSuppliers]);

  const list = externalSuppliers ?? internalSuppliers;

  const handleCreate = async () => {
    const clean = newName.trim();
    if (!clean) return;
    setSaving(true);
    setErr('');
    try {
      const created = await api.post<Supplier>('/api/suppliers', { nombre: clean });
      if (!externalSuppliers) {
        setInternalSuppliers((prev) =>
          [...prev.filter((s) => s.id !== created.id), created].sort((a, b) =>
            a.nombre.localeCompare(b.nombre),
          ),
        );
      }
      onSupplierCreated?.(created);
      onChange(created.nombre);
      setNewName('');
      setAdding(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error creando proveedor');
    } finally {
      setSaving(false);
    }
  };

  const hasCurrentInList =
    !value || list.some((s) => s.nombre.toLowerCase() === value.toLowerCase());

  if (adding) {
    return (
      <div className={`space-y-1 ${className}`}>
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCreate();
              } else if (e.key === 'Escape') {
                setAdding(false);
              }
            }}
            placeholder="Nombre nuevo proveedor..."
            autoFocus
            className="w-full rounded-lg border border-[#29A8DC] bg-white px-2.5 py-1.5 text-xs outline-none"
          />
          <button
            type="button"
            disabled={saving || !newName.trim()}
            onClick={handleCreate}
            title="Guardar proveedor"
            className="rounded-lg bg-[#29A8DC] p-1.5 text-white hover:bg-[#1f95c7] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setErr('');
            }}
            title="Cancelar"
            className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {err && <div className="text-[11px] text-rose-600">{err}</div>}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#29A8DC]"
      >
        <option value="">{placeholder}</option>
        {!hasCurrentInList && <option value={value}>{value}</option>}
        {list.map((s) => (
          <option key={s.id} value={s.nombre}>
            {s.nombre}
          </option>
        ))}
      </select>
      {allowCreate && (
        <button
          type="button"
          onClick={() => setAdding(true)}
          title="Agregar nuevo proveedor"
          className="shrink-0 rounded-lg border border-slate-300 bg-white p-1.5 text-[#0C3A5E] hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
