"use client";

import { Save, Trash2, X } from "lucide-react";
import { SortIcon } from "@/app/_components/sort-icon";

export type SortState = { key: string; desc: boolean };

export function ActionButtons({ saving, onSave, onCancel, onDelete, deleting }: {
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  return <div className="flex items-center gap-2">
    <button type="button" title="Enregistrer" onClick={onSave} disabled={saving} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button>
    {onDelete ? <button type="button" title="Supprimer" onClick={onDelete} disabled={saving || deleting} className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button> : null}
    <button type="button" title="Annuler" onClick={onCancel} disabled={saving} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-50"><X className="h-4 w-4" /></button>
  </div>;
}

export function SortButton({ label, sort, sortKey, onSort }: {
  label: string;
  sort: SortState;
  sortKey: string;
  onSort: (state: SortState) => void;
}) {
  const direction = sort.key === sortKey ? sort.desc ? "desc" : "asc" : false;
  return <button type="button" onClick={() => onSort({ key: sortKey, desc: sort.key === sortKey ? !sort.desc : false })} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600">{label}<SortIcon direction={direction} /></button>;
}
