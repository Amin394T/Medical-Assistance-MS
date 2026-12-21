"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SquarePen, SquarePlus } from "lucide-react";

import { createMedicalDocument, deleteMedicalDocument, listRecordMedicalDocumentsPage, updateMedicalDocument } from "@/db/actions/medicalDocuments";
import { formatDateTime } from "@/app/_library/date-format";
import { omitKey } from "@/app/_library/object-utils";
import { notify, notifyError } from "@/app/_library/notifications";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";
import { medicalDocumentTypeLabels, medicalDocumentTypeValues } from "@/db/library/medicalDocumentTypes";
import { ActionButtons, SortButton } from "./medical-record-grid-controls";
import type { SortState } from "./medical-record-grid-controls";

type DocumentPage = Awaited<ReturnType<typeof listRecordMedicalDocumentsPage>>;
type DocumentRow = DocumentPage["rows"][number];
type DocumentDraft = {
  type: string;
  generationDate: Date;
  observation: string;
};

const documentColumns = [
  ["type", "Type"],
  ["generationDate", "Date de Génération"],
  ["filePath", "Fichier"],
  ["observation", "Observation"],
] as const;

const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function MedicalDocumentsTable({ recordId, initialDocuments, readOnly }: {
  recordId: number;
  initialDocuments: DocumentPage;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [documents, setDocuments] = useState(initialDocuments);
  const [sort, setSort] = useState<SortState>({ key: initialDocuments.sort, desc: initialDocuments.sortDesc });
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, DocumentDraft>>({});
  const [deletingIds, setDeletingIds] = useState<number[]>([]);
  const [newDocument, setNewDocument] = useState<DocumentDraft | null>(null);
  const [saving, setSaving] = useState<number | "new" | null>(null);

  const loadDocuments = async (page: number, nextSort = sort) => {
    setLoading(true);
    try {
      setDocuments(await listRecordMedicalDocumentsPage(recordId, { page, sort: nextSort.key, sortDesc: nextSort.desc }));
    } catch (error) {
      notifyError(error, "Les documents médicaux n'ont pas pu être chargés.");
    } finally {
      setLoading(false);
    }
  };
  const updateSort = (nextSort: SortState) => {
    setSort(nextSort);
    void loadDocuments(1, nextSort);
  };
  const saveDocument = async (row?: DocumentRow) => {
    const key = row?.id ?? "new";
    const draft = row ? drafts[row.id] : newDocument;
    if (!draft || readOnly) return;
    setSaving(key);
    try {
      const values = documentValues(draft);
      if (row && deletingIds.includes(row.id)) {
        await deleteMedicalDocument(row.id);
        notify("Document médical supprimé.");
      } else {
        if (row) await updateMedicalDocument(row.id, values);
        else await createMedicalDocument(recordId, values);
        notify(row ? "Document médical mis à jour." : "Document médical créé.");
      }
      if (row) {
        setDrafts((current) => omitKey(current, row.id));
        setDeletingIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewDocument(null);
      }
      await loadDocuments(documents.page);
      router.refresh();
    } catch (error) {
      notifyError(error, "Le document médical n'a pas pu être enregistré.");
    } finally {
      setSaving(null);
    }
  };

  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex items-center justify-between gap-4 px-5 py-5">
      <h2 className="text-xl font-bold text-teal-800">Documents Médicaux</h2>
      {!readOnly ? <button type="button" onClick={() => setNewDocument(createDocumentDraft())} disabled={newDocument !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Ajouter un Document</button> : null}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{documentColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={sort} sortKey={key} onSort={updateSort} /></th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {!readOnly && newDocument ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={saving === "new"} onSave={() => void saveDocument()} onCancel={() => setNewDocument(null)} /></td><DocumentFields draft={newDocument} onChange={(patch) => setNewDocument((current) => current ? { ...current, ...patch } : current)} /></tr> : null}
          {documents.rows.length ? documents.rows.map((row) => {
            const draft = drafts[row.id];
            const deleting = deletingIds.includes(row.id);
            const values = draft ?? documentDraftFromRow(row);
            return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
              <td className="whitespace-nowrap px-5 py-3 align-middle">{draft && !readOnly
                ? <ActionButtons saving={saving === row.id} onSave={() => void saveDocument(row)} onCancel={() => { setDrafts((current) => omitKey(current, row.id)); setDeletingIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingIds((current) => [...current, row.id])} deleting={deleting} />
                : !readOnly ? <button type="button" title="Modifier" onClick={() => setDrafts((current) => ({ ...current, [row.id]: documentDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button> : null}</td>
              {draft && !readOnly ? <DocumentFields draft={values} row={row} onChange={(patch) => setDrafts((current) => ({ ...current, [row.id]: { ...values, ...patch } }))} /> : <DocumentCells row={row} />}
            </tr>;
          }) : !newDocument ? <tr><td colSpan={documentColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">Aucun document médical.</td></tr> : null}
        </tbody>
      </table>
    </div>
    <ClientServerPagination page={documents.page} pageSize={documents.pageSize} totalCount={documents.totalCount} pending={loading} onPageChange={(page) => void loadDocuments(page)} />
  </section>;
}

function DocumentFields({ draft, row, onChange }: {
  draft: DocumentDraft;
  row?: DocumentRow;
  onChange: (patch: Partial<DocumentDraft>) => void;
}) {
  return <>
    <td className="px-3 py-3"><select required value={draft.type} onChange={(event) => onChange({ type: event.target.value })} className={inputClass}><option value="">Sélectionner un Type</option>{documentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td>
    <td className="whitespace-nowrap px-3 py-3 text-slate-600">{formatDateTime(draft.generationDate)}</td>
    <td className="whitespace-nowrap px-3 py-3">{row ? <DocumentFileLink row={row} /> : <span className="text-slate-500">Généré à l&apos;Enregistrement</span>}</td>
    <td className="px-3 py-3"><input value={draft.observation} onChange={(event) => onChange({ observation: event.target.value })} className={inputClass} /></td>
  </>;
}

function DocumentCells({ row }: { row: DocumentRow }) {
  const typeLabel = medicalDocumentTypeLabels[row.type] ?? row.type;
  return <>
    <td className="whitespace-nowrap px-5 py-4">{typeLabel}</td>
    <td className="whitespace-nowrap px-5 py-4">{formatDateTime(row.generationDate)}</td>
    <td className="whitespace-nowrap px-5 py-4"><DocumentFileLink row={row} /></td>
    <td className="whitespace-nowrap px-5 py-4">{row.observation ?? "—"}</td>
  </>;
}

function DocumentFileLink({ row }: { row: DocumentRow }) {
  return <a href={`/api/files/medical-documents/${row.id}`} className="font-medium text-teal-700 decoration-teal-300 hover:text-teal-900">
    {row.fileName}
  </a>;
}

function documentDraftFromRow(row: DocumentRow): DocumentDraft {
  return { type: row.type, generationDate: row.generationDate, observation: row.observation ?? "" };
}

function createDocumentDraft(): DocumentDraft {
  return { type: "", generationDate: new Date(), observation: "" };
}

function documentValues(draft: DocumentDraft) {
  return { type: draft.type as DocumentRow["type"], observation: draft.observation || null };
}

const documentTypes = medicalDocumentTypeValues.map((value) => [value, medicalDocumentTypeLabels[value]] as const);
