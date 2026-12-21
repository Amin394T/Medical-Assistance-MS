"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RotateCcw, Save, SquarePen, SquarePlus, Trash2, X } from "lucide-react";
import { createColumnHelper, createSortedRowModel, rowSortingFeature, tableFeatures, useTable } from "@tanstack/react-table";
import type { SortingState } from "@tanstack/react-table";
import { omitKey } from "@/app/_library/object-utils";
import { toggleSingleSort } from "@/app/_library/table-sorting";
import { SortIcon } from "@/app/_components/sort-icon";
import { ServerGridPagination } from "@/app/_components/server-grid-pagination";
import { buildGridListHref } from "@/app/_library/grid-list-query";

import { createServiceType, deleteServiceType, updateServiceType } from "@/db/actions/serviceTypes";
import type { listServiceTypesPage } from "@/db/actions/serviceTypes";
import { notify, notifyError } from "@/app/_library/notifications";

type ServiceTypeList = Awaited<ReturnType<typeof listServiceTypesPage>>;
type ServiceTypeRow = ServiceTypeList["rows"][number];
type ServiceTypeDraft = { label: string; paymentAmount: string; billingAmount: string; taxRate: string; targetProfile: string };

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    text: (rowA, rowB, columnId) => String(rowA.getValue(columnId) ?? "").localeCompare(String(rowB.getValue(columnId) ?? ""), undefined, { numeric: true, sensitivity: "base" }),
  },
});

const columnHelper = createColumnHelper<typeof features, ServiceTypeRow>();
const columns = columnHelper.columns([
  columnHelper.accessor("label", { header: "Nom de la Prestation", sortFn: "text" }),
  columnHelper.accessor("paymentAmount", { header: "Montant à Payer" }),
  columnHelper.accessor("billingAmount", { header: "Montant à Facturer" }),
  columnHelper.accessor("taxRate", { header: "Taux de Taxe" }),
  columnHelper.accessor("targetProfile", { header: "Profil Cible", sortFn: "text" }),
]);

const filterClass = "h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";
const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function ServiceTypesTable({ rows, profiles, totalCount, page, pageSize, filters: initialFilters, sort, sortDesc }: ServiceTypeList & { profiles: string[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [sorting, setSorting] = useState<SortingState>([{ id: sort, desc: sortDesc }]);
  const [drafts, setDrafts] = useState<Record<string, ServiceTypeDraft>>({});
  const [deleting, setDeleting] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [newDraft, setNewDraft] = useState<ServiceTypeDraft | null>(null);
  const [newSaving, setNewSaving] = useState(false);

  const applyFilters = () => router.replace(buildGridListHref(pathname, filters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  const table = useTable({ features, columns, data: rows, state: { sorting }, manualSorting: true });

  const resetTable = () => {
    const emptyFilters = { label: "", profile: "" };
    setFilters(emptyFilters);
    setSorting([{ id: "targetProfile", desc: false }]);
    router.replace(buildGridListHref(pathname, emptyFilters, 1, "targetProfile", false), { scroll: false });
  };
  const updateSort = (columnId: string) => {
    const [next] = toggleSingleSort(sorting, columnId, { id: "targetProfile", desc: false });
    setSorting([next]);
    router.replace(buildGridListHref(pathname, initialFilters, 1, next.id, next.desc), { scroll: false });
  };
  const startCreate = () => {
    setNewDraft({ label: "", paymentAmount: "0", billingAmount: "0", taxRate: "0", targetProfile: profiles[0] ?? "" });
  };
  const saveNew = async () => {
    if (!newDraft) return;
    setNewSaving(true);
    try {
      await createServiceType(toServiceTypeValues(newDraft));
      setNewDraft(null);
      notify("Type de prestation créé.");
      router.refresh();
    } catch (error) {
      notifyError(error, "Le type de prestation n'a pas pu être enregistré.");
    } finally {
      setNewSaving(false);
    }
  };
  const saveRow = async (row: ServiceTypeRow) => {
    const key = String(row.id);
    const draft = drafts[key];
    if (!draft) return;
    setSaving((current) => ({ ...current, [key]: true }));
    try {
      if (deleting[key]) {
        await deleteServiceType(row.id);
        notify("Type de prestation supprimé.");
      } else {
        await updateServiceType(row.id, { id: row.id, ...toServiceTypeValues(draft) });
        notify("Type de prestation mis à jour.");
      }
      clearRowState(key);
      router.refresh();
    } catch (error) {
      notifyError(error, "Le type de prestation n'a pas pu être enregistré.");
    } finally {
      setSaving((current) => ({ ...current, [key]: false }));
    }
  };
  const clearRowState = (key: string) => {
    setDrafts((current) => omitKey(current, key));
    setDeleting((current) => omitKey(current, key));
  };

  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-end gap-3 px-5 py-5">
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Nom de la Prestation</span><input value={filters.label} onChange={(event) => setFilters((current) => ({ ...current, label: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Tous" /></label>
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Profil Cible</span><input value={filters.profile} onChange={(event) => setFilters((current) => ({ ...current, profile: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Tous" /></label>
      <div className="ml-auto flex shrink-0 items-end justify-end gap-2"><button type="button" onClick={resetTable} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><RotateCcw className="h-3.5 w-3.5" />Réinitialiser le Tableau</button><button type="button" onClick={startCreate} disabled={newDraft !== null} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Créer une Prestation</button></div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{table.getHeaderGroups().map((group) => <tr key={group.id}><th className="px-5 py-3"></th>{group.headers.map((header) => { const sorted = header.column.getIsSorted(); return <th key={header.id} className="whitespace-nowrap px-5 py-3 font-semibold"><button type="button" onClick={() => updateSort(header.column.id)} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600"><table.FlexRender header={header} /><SortIcon direction={sorted} /></button></th>; })}</tr>)}</thead>
        <tbody className="divide-y divide-slate-100">
          {newDraft ? <tr className="bg-teal-50/50"><td className="whitespace-nowrap px-5 py-3 align-top"><div className="flex gap-2"><button type="button" title="Enregistrer" onClick={() => void saveNew()} disabled={newSaving} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button><button type="button" title="Annuler" onClick={() => setNewDraft(null)} disabled={newSaving} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button></div></td>
            <td className="px-3 py-3"><input value={newDraft.label} onChange={(event) => setNewDraft({ ...newDraft, label: event.target.value })} className={inputClass} /></td>
            <td className="px-3 py-3"><AmountInput value={newDraft.paymentAmount} onChange={(paymentAmount) => setNewDraft({ ...newDraft, paymentAmount })} /></td>
            <td className="px-3 py-3"><AmountInput value={newDraft.billingAmount} onChange={(billingAmount) => setNewDraft({ ...newDraft, billingAmount })} /></td>
            <td className="px-3 py-3"><AmountInput value={newDraft.taxRate} onChange={(taxRate) => setNewDraft({ ...newDraft, taxRate })} /></td>
            <td className="px-3 py-3"><ProfileInput value={newDraft.targetProfile} profiles={profiles} onChange={(targetProfile) => setNewDraft({ ...newDraft, targetProfile })} /></td>
          </tr> : null}
          {!table.getRowModel().rows.length && !newDraft ? <tr><td colSpan={columns.length + 1} className="px-5 py-16 text-center text-sm text-slate-500">Aucun type de prestation ne correspond à ces filtres.</td></tr> : table.getRowModel().rows.map((row) => {
            const serviceType = row.original;
            const key = String(serviceType.id);
            const draft = drafts[key];
            const markedForDeletion = deleting[key] === true;
            const values = draft ?? {
              label: serviceType.label,
              paymentAmount: String(serviceType.paymentAmount),
              billingAmount: String(serviceType.billingAmount),
              taxRate: String(serviceType.taxRate),
              targetProfile: serviceType.targetProfile,
            };
            const updateDraft = (patch: Partial<ServiceTypeDraft>) => setDrafts((current) => ({ ...current, [key]: { ...values, ...patch } }));
            return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${markedForDeletion ? "bg-rose-50 text-rose-800" : ""}`}>
              <td className="whitespace-nowrap px-5 py-3 align-middle"><div className="flex gap-2">{draft
                ? <><button type="button" title="Enregistrer" onClick={() => void saveRow(serviceType)} disabled={saving[key]} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button><button type="button" title="Supprimer" onClick={() => setDeleting((current) => ({ ...current, [key]: !markedForDeletion }))} disabled={saving[key] || markedForDeletion} className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button><button type="button" title="Annuler" onClick={() => clearRowState(key)} disabled={saving[key]} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button></>
                : <button type="button" title="Modifier" onClick={() => setDrafts((current) => ({ ...current, [key]: { label: serviceType.label, paymentAmount: String(serviceType.paymentAmount), billingAmount: String(serviceType.billingAmount), taxRate: String(serviceType.taxRate), targetProfile: serviceType.targetProfile } }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</div></td>
              {row.getAllCells().map((cell) => <td key={cell.id} className="max-w-xs whitespace-nowrap px-3 py-3 text-slate-700">{draft
                ? cell.column.id === "targetProfile"
                  ? <ProfileInput value={values.targetProfile} profiles={profiles} onChange={(targetProfile) => updateDraft({ targetProfile })} />
                  : cell.column.id === "label"
                    ? <input  value={values.label} onChange={(event) => updateDraft({ label: event.target.value })} className={inputClass} />
                    : <AmountInput value={values[cell.column.id as keyof ServiceTypeDraft]} onChange={(value) => updateDraft({ [cell.column.id]: value })} />
                : cell.column.id === "paymentAmount" || cell.column.id === "billingAmount" || cell.column.id === "taxRate"
                  ? Number(cell.getValue()).toFixed(2)
                  : String(cell.getValue())}</td>)}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <ServerGridPagination pathname={pathname} page={page} pageSize={pageSize} totalCount={totalCount} filters={initialFilters} sort={sorting[0]?.id ?? sort} sortDesc={sorting[0]?.desc ?? sortDesc} />
  </div>;
}

function AmountInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <input type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} />;
}

function ProfileInput({ value, profiles, onChange }: { value: string; profiles: string[]; onChange: (value: string) => void }) {
  const listId = "service-type-target-profiles";
  return <><input  list={listId} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} /><datalist id={listId}>{profiles.map((profile) => <option key={profile} value={profile} />)}</datalist></>;
}

function toServiceTypeValues(draft: ServiceTypeDraft) {
  const label = draft.label.trim();
  const targetProfile = draft.targetProfile.trim();
  const paymentAmount = Number(draft.paymentAmount);
  const billingAmount = Number(draft.billingAmount);
  const taxRate = Number(draft.taxRate);
  if (!label) throw new Error("Le nom est obligatoire.");
  if (!targetProfile) throw new Error("Le profil cible est obligatoire.");
  for (const [name, value] of [["Montant à Payer", paymentAmount], ["Montant à Facturer", billingAmount], ["Taux de Taxe", taxRate]] as const) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${name} doit être un nombre positif ou nul.`);
  }
  return { label, paymentAmount, billingAmount, taxRate, targetProfile };
}

