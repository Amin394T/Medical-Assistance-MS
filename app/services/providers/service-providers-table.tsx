"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Download, RotateCcw, Save, SquarePen, SquarePlus, Trash2, X } from "lucide-react";
import { createColumnHelper, createSortedRowModel, rowSortingFeature, tableFeatures, useTable } from "@tanstack/react-table";
import type { SortingState } from "@tanstack/react-table";
import { omitKey } from "@/app/_library/object-utils";
import { toggleSingleSort } from "@/app/_library/table-sorting";
import { SortIcon } from "@/app/_components/sort-icon";
import { downloadCsvFile } from "@/app/_library/csv-export";
import { buildGridListHref } from "@/app/_library/grid-list-query";
import { ServerGridPagination } from "@/app/_components/server-grid-pagination";

import {
  createServiceProvider,
  deleteServiceProvider,
  listServiceProviders,
  updateServiceProvider,
} from "@/db/actions/serviceProviders";
import type { listServiceProvidersPage } from "@/db/actions/serviceProviders";
import { notify, notifyError } from "@/app/_library/notifications";

type ProviderList = Awaited<ReturnType<typeof listServiceProvidersPage>>;
type ProviderRow = ProviderList["rows"][number];
type ProviderDraft = { label: string; profile: string; contactName: string; phone: string; email: string };

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    text: (rowA, rowB, columnId) => String(rowA.getValue(columnId) ?? "").localeCompare(String(rowB.getValue(columnId) ?? ""), undefined, { numeric: true, sensitivity: "base" }),
  },
});

const columnHelper = createColumnHelper<typeof features, ProviderRow>();
const columns = columnHelper.columns([
  columnHelper.accessor("label", { header: "Nom du Prestataire", sortFn: "text" }),
  columnHelper.accessor("profile", { header: "Profil", sortFn: "text" }),
  columnHelper.accessor("contactName", { header: "Nom du Contact", sortFn: "text" }),
  columnHelper.accessor("phone", { header: "Téléphone", sortFn: "text" }),
  columnHelper.accessor("email", { header: "E-mail", sortFn: "text" }),
]);

const filterClass = "h-9 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 outline-none transition focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-100";
const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function ServiceProvidersTable({ rows, profiles, totalCount, page, pageSize, filters: initialFilters, sort, sortDesc }: ProviderList & { profiles: string[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [sorting, setSorting] = useState<SortingState>([{ id: sort, desc: sortDesc }]);
  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({});
  const [deleting, setDeleting] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [newDraft, setNewDraft] = useState<ProviderDraft | null>(null);
  const [newSaving, setNewSaving] = useState(false);

  const applyFilters = () => router.replace(buildGridListHref(pathname, filters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  const applyFilterChange = (key: keyof typeof initialFilters, value: string) => {
    const nextFilters = { ...initialFilters, [key]: value };
    setFilters((current) => ({ ...current, [key]: value }));
    router.replace(buildGridListHref(pathname, nextFilters, 1, sorting[0]?.id ?? sort, sorting[0]?.desc ?? sortDesc), { scroll: false });
  };
  const table = useTable({ features, columns, data: rows, state: { sorting }, manualSorting: true });

  const exportRows = async () => {
    try {
      const allRows = await listServiceProviders();
      const exportableRows = allRows.filter((row) =>
        row.label.toLowerCase().includes(initialFilters.label.trim().toLowerCase()) &&
        (!initialFilters.profile || row.profile === initialFilters.profile),
      );
      downloadCsvFile("prestataires-de-soins.csv", ["Nom du Prestataire", "Profil", "Nom du Contact", "Téléphone", "E-mail"],
        exportableRows.map((row) => [row.label, formatProfile(row.profile), row.contactName, row.phone, row.email]));
    } catch (error) {
      notifyError(error, "Les prestataires de soins n'ont pas pu être exportés.");
    }
  };
  const resetTable = () => {
    const emptyFilters = { label: "", profile: "" };
    setFilters(emptyFilters);
    setSorting([{ id: "label", desc: false }]);
    router.replace(buildGridListHref(pathname, emptyFilters, 1, "label", false), { scroll: false });
  };
  const updateSort = (columnId: string) => {
    const [next] = toggleSingleSort(sorting, columnId, { id: "label", desc: false });
    setSorting([next]);
    router.replace(buildGridListHref(pathname, initialFilters, 1, next.id, next.desc), { scroll: false });
  };
  const startCreate = () => {
    setNewDraft({ label: "", profile: profiles[0] ?? "", contactName: "", phone: "", email: "" });
  };
  const saveNew = async () => {
    if (!newDraft) return;
    setNewSaving(true);
    try {
      await createServiceProvider(toProviderValues(newDraft));
      setNewDraft(null);
      notify("Prestataire de soins créé.");
      router.refresh();
    } catch (error) {
      notifyError(error, "Le prestataire n'a pas pu être enregistré.");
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
        await deleteServiceProvider(row.id);
        notify("Prestataire de soins supprimé.");
      } else {
        await updateServiceProvider(row.id, { id: row.id, ...toProviderValues(draft) });
        notify("Prestataire de soins mis à jour.");
      }
      clearRowState(key);
      router.refresh();
    } catch (error) {
      notifyError(error, "Le prestataire n'a pas pu être enregistré.");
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
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Nom du Prestataire</span><input value={filters.label} onChange={(event) => setFilters((current) => ({ ...current, label: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyFilters(); } }} className={filterClass} placeholder="Tous" /></label>
      <label className="block w-full max-w-56"><span className="mb-1 block text-[11px] font-semibold text-slate-500">Profil</span><select value={filters.profile} onChange={(event) => applyFilterChange("profile", event.target.value)} className={filterClass}><option value="">Tous les Profils</option>{profiles.map((profile) => <option key={profile} value={profile}>{formatProfile(profile)}</option>)}</select></label>
      <div className="ml-auto flex shrink-0 items-end justify-end gap-2"><button type="button" onClick={exportRows} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><Download className="h-3.5 w-3.5" />Télécharger</button><button type="button" onClick={resetTable} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-300 hover:text-teal-700"><RotateCcw className="h-3.5 w-3.5" />Réinitialiser</button><button type="button" onClick={startCreate} disabled={newDraft !== null} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Créer un Prestataire</button></div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">{table.getHeaderGroups().map((group) => <tr key={group.id}><th className="px-5 py-3"></th>{group.headers.map((header) => { const sorted = header.column.getIsSorted(); return <th key={header.id} className="whitespace-nowrap px-5 py-3 font-semibold"><button type="button" onClick={() => updateSort(header.column.id)} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600"><table.FlexRender header={header} /><SortIcon direction={sorted} /></button></th>; })}</tr>)}</thead>
        <tbody className="divide-y divide-slate-100">
          {newDraft ? <tr className="bg-teal-50/50"><td className="whitespace-nowrap px-5 py-3 align-top"><div className="flex gap-2"><button type="button" title="Enregistrer" onClick={() => void saveNew()} disabled={newSaving} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button><button type="button" title="Annuler" onClick={() => setNewDraft(null)} disabled={newSaving} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button></div></td>
            <td className="px-3 py-3"><input value={newDraft.label} onChange={(event) => setNewDraft({ ...newDraft, label: event.target.value })} className={inputClass} /></td>
            <td className="px-3 py-3"><ProfileInput value={newDraft.profile} profiles={profiles} onChange={(profile) => setNewDraft({ ...newDraft, profile })} /></td>
            <td className="px-3 py-3"><input value={newDraft.contactName} onChange={(event) => setNewDraft({ ...newDraft, contactName: event.target.value })} className={inputClass} /></td>
            <td className="px-3 py-3"><input value={newDraft.phone} onChange={(event) => setNewDraft({ ...newDraft, phone: event.target.value })} className={inputClass} /></td>
            <td className="px-3 py-3"><input type="email" value={newDraft.email} onChange={(event) => setNewDraft({ ...newDraft, email: event.target.value })} className={inputClass} /></td>
          </tr> : null}
          {!table.getRowModel().rows.length && !newDraft ? <tr><td colSpan={columns.length + 1} className="px-5 py-16 text-center text-sm text-slate-500">Aucun prestataire de soins ne correspond à ces filtres.</td></tr> : table.getRowModel().rows.map((row) => {
            const provider = row.original;
            const key = String(provider.id);
            const draft = drafts[key];
            const markedForDeletion = deleting[key] === true;
            const values = draft ?? { label: provider.label, profile: provider.profile, contactName: provider.contactName ?? "", phone: provider.phone ?? "", email: provider.email ?? "" };
            const updateDraft = (patch: Partial<ProviderDraft>) => setDrafts((current) => ({ ...current, [key]: { ...values, ...patch } }));
            return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${markedForDeletion ? "bg-rose-50 text-rose-800" : ""}`}>
              <td className="whitespace-nowrap px-5 py-3 align-middle"><div className="flex gap-2">{draft
                ? <><button type="button" title="Enregistrer" onClick={() => void saveRow(provider)} disabled={saving[key]} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button><button type="button" title="Supprimer" onClick={() => setDeleting((current) => ({ ...current, [key]: !markedForDeletion }))} disabled={saving[key] || markedForDeletion} className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button><button type="button" title="Annuler" onClick={() => clearRowState(key)} disabled={saving[key]} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"><X className="h-4 w-4" /></button></>
                : <button type="button" title="Modifier" onClick={() => setDrafts((current) => ({ ...current, [key]: { label: provider.label, profile: provider.profile, contactName: provider.contactName ?? "", phone: provider.phone ?? "", email: provider.email ?? "" } }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</div></td>
              {row.getAllCells().map((cell) => <td key={cell.id} className="max-w-xs whitespace-nowrap px-3 py-3 text-slate-700">{draft
                ? cell.column.id === "profile"
                  ? <ProfileInput value={values.profile} profiles={profiles} onChange={(profile) => updateDraft({ profile })} />
                  : <input  type={cell.column.id === "email" ? "email" : "text"} value={values[cell.column.id as keyof ProviderDraft]} onChange={(event) => updateDraft({ [cell.column.id]: event.target.value })} className={inputClass} />
                : cell.column.id === "profile" ? formatProfile(provider.profile) : (cell.getValue() == null || cell.getValue() === "" ? "—" : String(cell.getValue()))}</td>)}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <ServerGridPagination pathname={pathname} page={page} pageSize={pageSize} totalCount={totalCount} filters={initialFilters} sort={sorting[0]?.id ?? sort} sortDesc={sorting[0]?.desc ?? sortDesc} />
  </div>;
}

function ProfileInput({ value, profiles, onChange }: { value: string; profiles: string[]; onChange: (value: string) => void }) {
  return <select  value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>{profiles.map((profile) => <option key={profile} value={profile}>{formatProfile(profile)}</option>)}</select>;
}

function formatProfile(profile: string) {
  return profile.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function toProviderValues(draft: ProviderDraft) {
  const label = draft.label.trim();
  const profile = draft.profile.trim();
  const phone = draft.phone.trim();
  if (!label) throw new Error("Le nom est obligatoire.");
  if (!profile) throw new Error("Le profil est obligatoire.");
  if (!phone) throw new Error("Le téléphone est obligatoire.");
  return { label, profile, contactName: draft.contactName.trim() || null, phone, email: draft.email.trim() || null };
}

