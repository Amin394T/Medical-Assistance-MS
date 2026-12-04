"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RotateCcw, Save, SquarePen, SquarePlus, Trash2, X } from "lucide-react";
import { createColumnHelper, createSortedRowModel, rowSortingFeature, tableFeatures, useTable } from "@tanstack/react-table";
import type { SortingState } from "@tanstack/react-table";

import {
  createInsuranceProvider,
  deleteInsuranceProvider,
  listInsuranceProviderCommissions,
  updateInsuranceProvider,
  updateInsuranceProviderCommissions,
} from "@/db/actions/insuranceProviders";
import type { listInsuranceProvidersPage } from "@/db/actions/insuranceProviders";
import { notify, notifyError } from "@/app/_lib/notifications";
import { omitKey } from "@/app/_lib/object-utils";
import { toggleSingleSort } from "@/app/_lib/table-sorting";
import { SortIcon } from "@/app/_components/sort-icon";
import { ServerGridPagination } from "@/app/_components/server-grid-pagination";
import { buildGridListHref } from "@/app/_lib/grid-list-query";

type ProviderList = Awaited<ReturnType<typeof listInsuranceProvidersPage>>;
type ProviderRow = ProviderList["rows"][number];
type ProviderDraft = { label: string; phone: string; email: string };
type CommissionType = "AT" | "MD" | "VP" | "SS" | "MP";
type CommissionDraft = { recordType: CommissionType; commission: string };

const recordTypes: { code: CommissionType; label: string }[] = [
  { code: "AT", label: "Accident du Travail" },
  { code: "MD", label: "Maladie et Douleurs" },
  { code: "VP", label: "Vérification de Police" },
  { code: "SS", label: "Service Spécial" },
  { code: "MP", label: "Maladie Professionnelle" },
];

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    text: (rowA, rowB, columnId) => String(rowA.getValue(columnId) ?? "").localeCompare(String(rowB.getValue(columnId) ?? ""), undefined, { numeric: true, sensitivity: "base" }),
  },
});

const columnHelper = createColumnHelper<typeof features, ProviderRow>();
const columns = columnHelper.columns([
  columnHelper.accessor("label", { header: "Nom", sortFn: "text" }),
  columnHelper.accessor("phone", { header: "Téléphone", sortFn: "text" }),
  columnHelper.accessor("email", { header: "Courriel", sortFn: "text" }),
  columnHelper.accessor("recordFees", { header: "Commissions par Dossier" }),
]);

const filterClass = "h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";
const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function InsuranceProvidersTable({ rows, totalCount, page, pageSize, filters: initialFilters, sort, sortDesc }: ProviderList) {
  const pathname = usePathname();
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [sorting, setSorting] = useState<SortingState>([{ id: sort, desc: sortDesc }]);
  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({});
  const [deleting, setDeleting] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [newDraft, setNewDraft] = useState<ProviderDraft | null>(null);
  const [newSaving, setNewSaving] = useState(false);
  const [feesDialog, setFeesDialog] = useState<{ providerId: number; label: string; items: CommissionDraft[]; loading: boolean; saving: boolean } | null>(null);

  useEffect(() => {
    if (JSON.stringify(filters) === JSON.stringify(initialFilters)) return;
    const timeout = window.setTimeout(() => {
      router.replace(buildGridListHref(pathname, filters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [filters, initialFilters, pathname, router, sort, sortDesc, sorting]);
  const table = useTable({ features, columns, data: rows, state: { sorting }, manualSorting: true });

  const resetTable = () => {
    const emptyFilters = { label: "" };
    setFilters(emptyFilters);
    setSorting([{ id: "label", desc: false }]);
    router.replace(buildGridListHref(pathname, emptyFilters, 1, "label", false), { scroll: false });
  };
  const updateSort = (columnId: string) => {
    const [next] = toggleSingleSort(sorting, columnId, { id: "label", desc: false });
    setSorting([next]);
    router.replace(buildGridListHref(pathname, filters, 1, next.id, next.desc), { scroll: false });
  };
  const startCreate = () => {
    setNewDraft({ label: "", phone: "", email: "" });
  };
  const saveNew = async () => {
    if (!newDraft) return;
    setNewSaving(true);
    try {
      await createInsuranceProvider(toProviderValues(newDraft));
      setNewDraft(null);
      notify("Compagnie d'Assurance Créée.");
      router.refresh();
    } catch (error) {
      notifyError(error, "The insurance provider could not be saved.");
    } finally {
      setNewSaving(false);
    }
  };
  const saveRow = async (row: ProviderRow) => {
    const key = String(row.id);
    const draft = drafts[key];
    if (!draft) return;
    setSaving((current) => ({ ...current, [key]: true }));
    try {
      if (deleting[key]) {
        await deleteInsuranceProvider(row.id);
        notify("Compagnie d'Assurance Supprimée.");
      } else {
        const values = { ...row, ...toProviderValues(draft) };
        await updateInsuranceProvider(row.id, values);
        notify("Compagnie d'Assurance Mise à Jour.");
      }
      clearRowState(key);
      router.refresh();
    } catch (error) {
      notifyError(error, "The insurance provider could not be saved.");
    } finally {
      setSaving((current) => ({ ...current, [key]: false }));
    }
  };
  const clearRowState = (key: string) => {
    setDrafts((current) => omitKey(current, key));
    setDeleting((current) => omitKey(current, key));
  };
  const openFees = async (row: ProviderRow) => {
    setFeesDialog({ providerId: row.id, label: row.label, items: [], loading: true, saving: false });
    try {
      const encodedItems = await listInsuranceProviderCommissions(row.id);
      const items = encodedItems.map((item) => {
        const [recordType, commission] = item.split("|");
        return { recordType: recordType as CommissionType, commission: commission ?? "0" };
      });
      setFeesDialog((current) => current?.providerId === row.id ? { ...current, items, loading: false } : current);
    } catch (error) {
      notifyError(error, "The provider commissions could not be loaded.");
      setFeesDialog((current) => current?.providerId === row.id ? null : current);
    }
  };
  const saveFees = async () => {
    if (!feesDialog) return;
    const dialog = feesDialog;
    setFeesDialog({ ...dialog, saving: true });
    try {
      await updateInsuranceProviderCommissions(dialog.providerId, dialog.items.map(({ recordType, commission }) => `${recordType}|${commission}`));
      setFeesDialog(null);
      notify("Provider commissions updated.");
      router.refresh();
    } catch (error) {
      notifyError(error, "The provider commissions could not be saved.");
      setFeesDialog((current) => current ? { ...current, saving: false } : current);
    }
  };

  return <>
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-end gap-3 px-5 py-5">
        <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Nom</span><input value={filters.label} onChange={(event) => setFilters((current) => ({ ...current, label: event.target.value }))} className={filterClass} placeholder="N'importe Lequel" /></label>
        <div className="ml-auto flex shrink-0 items-end justify-end gap-2"><button type="button" onClick={resetTable} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><RotateCcw className="h-3.5 w-3.5" />Réinitialiser le Tableau</button><button type="button" onClick={startCreate} disabled={newDraft !== null} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Créer une Compagnie</button></div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{table.getHeaderGroups().map((group) => <tr key={group.id}><th className="px-5 py-3"></th>{group.headers.map((header) => { const sorted = header.column.getIsSorted(); return <th key={header.id} className="whitespace-nowrap px-5 py-3 font-semibold"><button type="button" onClick={() => updateSort(header.column.id)} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600"><table.FlexRender header={header} /><SortIcon direction={sorted} /></button></th>; })}</tr>)}</thead>
          <tbody className="divide-y divide-slate-100">
            {newDraft ? <tr className="bg-teal-50/50"><td className="whitespace-nowrap px-5 py-3 align-top"><div className="flex gap-2"><button type="button" title="Enregistrer" onClick={() => void saveNew()} disabled={newSaving} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button><button type="button" title="Annuler" onClick={() => setNewDraft(null)} disabled={newSaving} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button></div></td><td className="px-3 py-3"><input value={newDraft.label} onChange={(event) => setNewDraft({ ...newDraft, label: event.target.value })} className={inputClass} /></td><td className="px-3 py-3"><input value={newDraft.phone} onChange={(event) => setNewDraft({ ...newDraft, phone: event.target.value })} className={inputClass} /></td><td className="px-3 py-3"><input type="email" value={newDraft.email} onChange={(event) => setNewDraft({ ...newDraft, email: event.target.value })} className={inputClass} /></td><td className="px-3 py-3 text-slate-500">À Configurer après la Création</td></tr> : null}
            {!table.getRowModel().rows.length && !newDraft ? <tr><td colSpan={columns.length + 1} className="px-5 py-16 text-center text-sm text-slate-500">Aucune Compagnie d&apos;Assurance ne Correspond à ce Filtre.</td></tr> : table.getRowModel().rows.map((row) => {
              const provider = row.original;
              const key = String(provider.id);
              const draft = drafts[key];
              const markedForDeletion = deleting[key] === true;
              const values = draft ?? { label: provider.label, phone: provider.phone ?? "", email: provider.email ?? "" };
              const updateDraft = (patch: Partial<ProviderDraft>) => setDrafts((current) => ({ ...current, [key]: { ...values, ...patch } }));
              return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${markedForDeletion ? "bg-rose-50 text-rose-800" : ""}`}>
                <td className="whitespace-nowrap px-5 py-3 align-middle"><div className="flex gap-2">{draft
                  ? <><button type="button" title="Enregistrer" onClick={() => void saveRow(provider)} disabled={saving[key]} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button><button type="button" title="Supprimer" onClick={() => setDeleting((current) => ({ ...current, [key]: !markedForDeletion }))} disabled={saving[key] || markedForDeletion} className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button><button type="button" title="Annuler" onClick={() => clearRowState(key)} disabled={saving[key]} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button></>
                  : <button type="button" title="Modifier" onClick={() => setDrafts((current) => ({ ...current, [key]: { label: provider.label, phone: provider.phone ?? "", email: provider.email ?? "" } }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</div></td>
                {row.getAllCells().map((cell) => <td key={cell.id} className="max-w-xs whitespace-nowrap px-3 py-3 text-slate-700">{draft
                  ? cell.column.id === "recordFees"
                    ? <button type="button" onClick={() => void openFees(provider)} className="font-medium text-teal-700 hover:underline">Modifier les Commissions</button>
                    : <input  type={cell.column.id === "email" ? "email" : "text"} value={values[cell.column.id as keyof ProviderDraft]} onChange={(event) => updateDraft({ [cell.column.id]: event.target.value })} className={inputClass} />
                  : cell.column.id === "recordFees"
                    ? <button type="button" onClick={() => void openFees(provider)} className="font-medium text-teal-700 hover:underline cursor-pointer">{provider.recordFees === null ? "0" : Number(provider.recordFees).toFixed(2)}</button>
                    : cell.getValue() == null || cell.getValue() === "" ? "—" : String(cell.getValue())}</td>)}
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <ServerGridPagination pathname={pathname} page={page} pageSize={pageSize} totalCount={totalCount} filters={filters} sort={sorting[0]?.id ?? sort} sortDesc={sorting[0]?.desc ?? sortDesc} />
    </div>
    {feesDialog ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !feesDialog.saving) setFeesDialog(null); }}>
      <section  className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4"><div><h2 id="record-fees-title" className="text-lg font-semibold text-slate-900">Commissions par Dossier</h2><p className="mt-1 text-sm text-slate-500">{feesDialog.label}</p></div><button type="button" onClick={() => setFeesDialog(null)} disabled={feesDialog.saving} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X className="h-4 w-4" /></button></div>
        <div className="p-5">
          {feesDialog.loading ? <p className="py-8 text-center text-sm text-slate-500">Chargement des Commissions...</p> : <div className="space-y-3">{feesDialog.items.map((item, index) => <label key={item.recordType} className="grid grid-cols-2 items-center gap-4"><span className="text-sm font-medium text-slate-700">{recordTypes[index]?.label ?? item.recordType}</span><input type="number" min="0" step="0.01" value={item.commission} onChange={(event) => setFeesDialog((current) => current ? { ...current, items: current.items.map((value, itemIndex) => itemIndex === index ? { ...value, commission: event.target.value } : value) } : current)} className={inputClass} /></label>)}</div>}
          <div className="mt-5 flex justify-end"><button type="button" onClick={() => void saveFees()} disabled={feesDialog.loading || feesDialog.saving} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{feesDialog.saving ? "Enregistrement..." : "Enregistrer les Commissions"}</button></div>
        </div>
      </section>
    </div> : null}
  </>;
}

function toProviderValues(draft: ProviderDraft) {
  const label = draft.label.trim();
  if (!label) throw new Error("Label is required.");
  return { label, phone: draft.phone.trim() || null, email: draft.email.trim() || null };
}

