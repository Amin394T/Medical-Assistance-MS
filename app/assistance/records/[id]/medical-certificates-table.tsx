"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SquarePen, SquarePlus } from "lucide-react";

import { createMedicalCertificate, deleteMedicalCertificate, listRecordMedicalCertificatesPage, updateMedicalCertificate } from "@/db/actions/medicalCertificates";
import { formatDate, toDateInputValue } from "@/app/_library/date-format";
import { omitKey } from "@/app/_library/object-utils";
import { notify, notifyError } from "@/app/_library/notifications";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";
import { ActionButtons, SortButton } from "./medical-record-grid-controls";
import type { SortState } from "./medical-record-grid-controls";

type CertificatePage = Awaited<ReturnType<typeof listRecordMedicalCertificatesPage>>;
type CertificateRow = CertificatePage["rows"][number];
type CertificateDraft = {
  type: string;
  compensationRate: string;
  dayCount: string;
  startDate: string;
  endDate: string;
  observation: string;
  upload: File | null;
};

const certificateColumns = [
  ["type", "Type"],
  ["startDate", "Date de Début"],
  ["dayCount", "Nombre de Jours"],
  ["endDate", "Date de Fin"],
  ["compensationRate", "Taux IPP"],
  ["observation", "Observation"],
  ["filePath", "Fichier"],
] as const;

const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function MedicalCertificatesTable({ recordId, initialCertificates, readOnly }: {
  recordId: number;
  initialCertificates: CertificatePage;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [certificates, setCertificates] = useState(initialCertificates);
  const [sort, setSort] = useState<SortState>({ key: initialCertificates.sort, desc: initialCertificates.sortDesc });
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, CertificateDraft>>({});
  const [deletingIds, setDeletingIds] = useState<number[]>([]);
  const [newCertificate, setNewCertificate] = useState<CertificateDraft | null>(null);
  const [saving, setSaving] = useState<number | "new" | null>(null);

  const loadCertificates = async (page: number, nextSort = sort) => {
    setLoading(true);
    try {
      setCertificates(await listRecordMedicalCertificatesPage(recordId, { page, sort: nextSort.key, sortDesc: nextSort.desc }));
    } catch (error) {
      notifyError(error, "Les certificats médicaux n'ont pas pu être chargés.");
    } finally {
      setLoading(false);
    }
  };
  const updateSort = (nextSort: SortState) => {
    setSort(nextSort);
    void loadCertificates(1, nextSort);
  };
  const saveCertificate = async (row?: CertificateRow) => {
    const key = row?.id ?? "new";
    const draft = row ? drafts[row.id] : newCertificate;
    if (!draft || readOnly) return;
    setSaving(key);
    try {
      const values = certificateValues(draft);
      const formData = new FormData();
      formData.set("values", JSON.stringify(values));
      if (draft.upload) formData.set("file", draft.upload);
      if (row && deletingIds.includes(row.id)) {
        await deleteMedicalCertificate(row.id);
        notify("Certificat médical supprimé.");
      } else {
        if (row) await updateMedicalCertificate(row.id, formData);
        else await createMedicalCertificate(recordId, formData);
        notify(row ? "Certificat médical mis à jour." : "Certificat médical créé.");
      }
      if (row) {
        setDrafts((current) => omitKey(current, row.id));
        setDeletingIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewCertificate(null);
      }
      await loadCertificates(certificates.page);
      router.refresh();
    } catch (error) {
      notifyError(error, "Le certificat médical n'a pas pu être enregistré.");
    } finally {
      setSaving(null);
    }
  };

  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex items-center justify-between gap-4 px-5 py-5">
      <h2 className="text-xl font-bold text-teal-800">Certificats Médicaux</h2>
      {!readOnly ? <button type="button" onClick={() => setNewCertificate(createCertificateDraft())} disabled={newCertificate !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Ajouter un Certificat</button> : null}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{certificateColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={sort} sortKey={key} onSort={updateSort} /></th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {!readOnly && newCertificate ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={saving === "new"} onSave={() => void saveCertificate()} onCancel={() => setNewCertificate(null)} /></td><CertificateFields draft={newCertificate} onChange={(patch) => setNewCertificate((current) => current ? updateCertificateDraft(current, patch) : current)} /></tr> : null}
          {certificates.rows.length ? certificates.rows.map((row) => {
            const draft = drafts[row.id];
            const deleting = deletingIds.includes(row.id);
            const values = draft ?? certificateDraftFromRow(row);
            return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
              <td className="whitespace-nowrap px-5 py-3 align-middle">{draft && !readOnly
                ? <ActionButtons saving={saving === row.id} onSave={() => void saveCertificate(row)} onCancel={() => { setDrafts((current) => omitKey(current, row.id)); setDeletingIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingIds((current) => [...current, row.id])} deleting={deleting} />
                : !readOnly ? <button type="button" title="Modifier" onClick={() => setDrafts((current) => ({ ...current, [row.id]: certificateDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button> : null}</td>
              {draft && !readOnly ? <CertificateFields draft={values} row={row} onChange={(patch) => setDrafts((current) => ({ ...current, [row.id]: updateCertificateDraft(values, patch) }))} /> : <CertificateCells row={row} />}
            </tr>;
          }) : !newCertificate ? <tr><td colSpan={certificateColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">Aucun certificat médical.</td></tr> : null}
        </tbody>
      </table>
    </div>
    <ClientServerPagination page={certificates.page} pageSize={certificates.pageSize} totalCount={certificates.totalCount} pending={loading} onPageChange={(page) => void loadCertificates(page)} />
  </section>;
}

function CertificateFields({ draft, row, onChange }: {
  draft: CertificateDraft;
  row?: CertificateRow;
  onChange: (patch: Partial<CertificateDraft>) => void;
}) {
  return <>
    <td className="px-3 py-3"><select required value={draft.type} onChange={(event) => onChange({ type: event.target.value })} className={inputClass}><option value="">Sélectionner un Type</option>{certificateTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td>
    <td className="px-3 py-3"><input type="date" required value={draft.startDate} onChange={(event) => onChange({ startDate: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input type="number" min="0" step="1" required value={draft.dayCount} onChange={(event) => onChange({ dayCount: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input type="date" readOnly value={draft.endDate} className={`${inputClass} bg-slate-100`} /></td>
    <td className="px-3 py-3"><input type="number" min="0" step="0.01" value={draft.compensationRate} onChange={(event) => onChange({ compensationRate: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input value={draft.observation} onChange={(event) => onChange({ observation: event.target.value })} className={inputClass} /></td>
    <td className="min-w-56 px-3 py-3">
      {row?.filePath ? <CertificateFileLink row={row} /> : <span className="text-slate-500">Aucun Fichier</span>}
      <input type="file" accept="image/jpeg,image/png" onChange={(event) => onChange({ upload: event.target.files?.[0] ?? null })} className="mt-2 block w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-teal-50 file:px-2 file:py-1 file:font-semibold file:text-teal-700" />
      {draft.upload ? <span className="mt-1 block truncate text-xs text-slate-500">{draft.upload.name}</span> : null}
    </td>
  </>;
}

function CertificateCells({ row }: { row: CertificateRow }) {
  const typeLabel = certificateTypes.find(([value]) => value === row.type)?.[1] ?? row.type;
  return <>
    <td className="whitespace-nowrap px-5 py-4">{typeLabel}</td>
    <td className="whitespace-nowrap px-5 py-4">{formatDate(row.startDate)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.dayCount}</td>
    <td className="whitespace-nowrap px-5 py-4">{formatDate(row.endDate)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.compensationRate ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.observation ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.filePath ? <CertificateFileLink row={row} /> : "—"}</td>
  </>;
}

function CertificateFileLink({ row }: { row: CertificateRow }) {
  return <a href={`/api/files/medical-certificates/${row.id}`} className="font-medium text-teal-700 decoration-teal-300 hover:text-teal-900">
    {row.filePath?.split("/").at(-1)}
  </a>;
}

function certificateDraftFromRow(row: CertificateRow): CertificateDraft {
  return {
    type: row.type,
    compensationRate: row.compensationRate === null ? "" : String(row.compensationRate),
    dayCount: String(row.dayCount),
    startDate: toDateInputValue(row.startDate),
    endDate: toDateInputValue(row.endDate),
    observation: row.observation ?? "",
    upload: null,
  };
}

function createCertificateDraft(): CertificateDraft {
  return { type: "", compensationRate: "", dayCount: "0", startDate: "", endDate: "", observation: "", upload: null };
}

function updateCertificateDraft(draft: CertificateDraft, patch: Partial<CertificateDraft>): CertificateDraft {
  const next = { ...draft, ...patch };
  next.endDate = calculateEndDate(next.startDate, next.dayCount);
  return next;
}

function calculateEndDate(startDate: string, dayCount: string) {
  if (!startDate || !/^\d+$/.test(dayCount)) return "";
  const date = new Date(`${startDate}T00:00:00`);
  date.setDate(date.getDate() + Number(dayCount));
  return toDateInputValue(date);
}

function certificateValues(draft: CertificateDraft) {
  return {
    type: draft.type as CertificateRow["type"],
    compensationRate: draft.compensationRate === "" ? null : Number(draft.compensationRate),
    dayCount: Number(draft.dayCount),
    startDate: new Date(`${draft.startDate}T00:00:00`),
    endDate: new Date(`${draft.endDate}T00:00:00`),
    observation: draft.observation || null,
  };
}

const certificateTypes = [
  ["INIT", "Initial"], ["PROL", "Prolongation"], ["AGGR", "Aggravation"],
  ["ABLA", "Ablation"], ["RECO", "Guérison"], ["WORK", "Reprise"], ["RELA", "Rechute"],
] as const;
