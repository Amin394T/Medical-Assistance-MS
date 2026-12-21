"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SquarePen, SquarePlus } from "lucide-react";

import { createRecordService, deleteService, listRecordServicesPage, updateService } from "@/db/actions/services";
import { formatBillingReference } from "@/app/_library/billing-reference";
import { formatDateTime, toDateTimeInputValue } from "@/app/_library/date-format";
import { omitKey } from "@/app/_library/object-utils";
import { notify, notifyError } from "@/app/_library/notifications";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";
import { ActionButtons, SortButton } from "./medical-record-grid-controls";
import type { SortState } from "./medical-record-grid-controls";

type ServicePage = Awaited<ReturnType<typeof listRecordServicesPage>>;
type ServiceRow = ServicePage["rows"][number];
type ServiceTypeOption = { id: number; label: string; targetProfile: string; paymentAmount: number; billingAmount: number; taxRate: number };
type ProviderOption = { id: number; label: string; profile: string };
type ServiceDraft = {
  serviceTypeId: string;
  serviceProviderId: string;
  date: string;
  place: string;
  observation: string;
  paymentAmount: string;
  billingAmount: string;
  taxRate: string;
};

const serviceColumns = [
  ["serviceProvider", "Prestataire"],
  ["serviceType", "Type de Prestation"],
  ["date", "Date"],
  ["place", "Lieu"],
  ["invoiceReference", "Facture"],
  ["settlementSettled", "Règlement"],
  ["observation", "Observation"],
] as const;

const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function MedicalServicesTable({ recordId, initialServices, serviceTypes, providers, readOnly }: {
  recordId: number;
  initialServices: ServicePage;
  serviceTypes: ServiceTypeOption[];
  providers: ProviderOption[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [services, setServices] = useState(initialServices);
  const [sort, setSort] = useState<SortState>({ key: initialServices.sort, desc: initialServices.sortDesc });
  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<Record<number, ServiceDraft>>({});
  const [deletingIds, setDeletingIds] = useState<number[]>([]);
  const [newService, setNewService] = useState<ServiceDraft | null>(null);
  const [saving, setSaving] = useState<number | "new" | null>(null);

  const loadServices = async (page: number, nextSort = sort) => {
    setLoading(true);
    try {
      setServices(await listRecordServicesPage(recordId, { page, sort: nextSort.key, sortDesc: nextSort.desc }));
    } catch (error) {
      notifyError(error, "Les prestations médicales n'ont pas pu être chargées.");
    } finally {
      setLoading(false);
    }
  };
  const updateSort = (nextSort: SortState) => {
    setSort(nextSort);
    void loadServices(1, nextSort);
  };
  const saveService = async (row?: ServiceRow) => {
    const key = row?.id ?? "new";
    const draft = row ? drafts[row.id] : newService;
    if (!draft || readOnly) return;
    if (!draft.serviceProviderId || !draft.serviceTypeId) {
      notify("Veuillez sélectionner un prestataire puis une prestation.", "error");
      return;
    }
    setSaving(key);
    try {
      if (row && deletingIds.includes(row.id)) {
        await deleteService(row.id);
        notify("Prestation supprimée.");
      } else {
        const values = serviceValues(draft);
        if (row) await updateService(row.id, values);
        else await createRecordService(recordId, values);
        notify(row ? "Prestation mise à jour." : "Prestation créée.");
      }
      if (row) {
        setDrafts((current) => omitKey(current, row.id));
        setDeletingIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewService(null);
      }
      await loadServices(services.page);
      router.refresh();
    } catch (error) {
      notifyError(error, "La prestation n'a pas pu être enregistrée.");
    } finally {
      setSaving(null);
    }
  };

  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex items-center justify-between gap-4 px-5 py-5">
      <h2 className="text-xl font-bold text-teal-800">Prestations Médicales</h2>
      {!readOnly ? <button type="button" onClick={() => setNewService(createServiceDraft())} disabled={newService !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Ajouter une Prestation</button> : null}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{serviceColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={sort} sortKey={key} onSort={updateSort} /></th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {!readOnly && newService ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={saving === "new"} onSave={() => void saveService()} onCancel={() => setNewService(null)} /></td><ServiceFields draft={newService} types={serviceTypes} providers={providers} onChange={(patch) => setNewService((current) => current ? { ...current, ...patch } : current)} /></tr> : null}
          {services.rows.length ? services.rows.map((row) => {
            const draft = drafts[row.id];
            const deleting = deletingIds.includes(row.id);
            const values = draft ?? serviceDraftFromRow(row);
            return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
              <td className="whitespace-nowrap px-5 py-3 align-middle">{draft && !readOnly
                ? <ActionButtons saving={saving === row.id} onSave={() => void saveService(row)} onCancel={() => { setDrafts((current) => omitKey(current, row.id)); setDeletingIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingIds((current) => [...current, row.id])} deleting={deleting} />
                : !readOnly ? <button type="button" title="Modifier" onClick={() => setDrafts((current) => ({ ...current, [row.id]: serviceDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button> : null}</td>
              {draft && !readOnly ? <ServiceFields draft={values} types={serviceTypes} providers={providers} onChange={(patch) => setDrafts((current) => ({ ...current, [row.id]: { ...values, ...patch } }))} /> : <ServiceCells row={row} />}
            </tr>;
          }) : !newService ? <tr><td colSpan={serviceColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">Aucune prestation médicale.</td></tr> : null}
        </tbody>
      </table>
    </div>
    <ClientServerPagination page={services.page} pageSize={services.pageSize} totalCount={services.totalCount} pending={loading} onPageChange={(page) => void loadServices(page)} />
  </section>;
}

function ServiceFields({ draft, types, providers, onChange }: { draft: ServiceDraft; types: ServiceTypeOption[]; providers: ProviderOption[]; onChange: (patch: Partial<ServiceDraft>) => void }) {
  const selectedProvider = providers.find((provider) => String(provider.id) === draft.serviceProviderId);
  const availableTypes = selectedProvider ? types.filter((type) => type.targetProfile === selectedProvider.profile) : [];
  return <>
    <td className="px-3 py-3"><ProviderPicker
      providerId={draft.serviceProviderId}
      providers={providers}
      onChange={(serviceProviderId) => onChange({
        serviceProviderId,
        serviceTypeId: "",
      })}
    /></td>
    <td className="px-3 py-3"><select required disabled={!selectedProvider} value={draft.serviceTypeId} onChange={(event) => {
      const type = availableTypes.find(({ id }) => String(id) === event.target.value);
      onChange({
        serviceTypeId: event.target.value,
        ...(type ? {
          paymentAmount: String(type.paymentAmount),
          billingAmount: String(type.billingAmount),
          taxRate: String(type.taxRate),
        } : {}),
      });
    }} className={inputClass}><option value="">Sélectionner une Prestation</option>{availableTypes.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}</select></td>
    <td className="px-3 py-3"><input type="datetime-local" required value={draft.date} onChange={(event) => onChange({ date: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input value={draft.place} onChange={(event) => onChange({ place: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3 text-slate-500">Définie automatiquement</td>
    <td className="px-3 py-3 text-slate-500">Défini automatiquement</td>
    <td className="px-3 py-3"><input value={draft.observation} onChange={(event) => onChange({ observation: event.target.value })} className={inputClass} /></td>
  </>;
}

function ProviderPicker({ providerId, providers, onChange }: {
  providerId: string;
  providers: ProviderOption[];
  onChange: (providerId: string) => void;
}) {
  const selectedProvider = providers.find((provider) => String(provider.id) === providerId);
  const [query, setQuery] = useState(selectedProvider?.label ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const matches = providers
    .filter((provider) => provider.label.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 8);

  return <div>
    <div className="flex gap-2">
      <input
        value={query}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setIsOpen(true);
          onChange("");
        }}
        className={inputClass}
        placeholder="Rechercher un Prestataire"
      />
      {selectedProvider ? <button
        type="button"
        onClick={() => { onChange(""); setQuery(""); setIsOpen(false); }}
        className="shrink-0 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:text-teal-700"
      >Effacer</button> : null}
    </div>
    {isOpen && query.trim() ? <div className="mt-1 max-h-56 overflow-y-auto border border-slate-200 bg-white shadow-lg">
      {matches.length ? matches.map((provider) => <button
        key={provider.id}
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => { onChange(String(provider.id)); setQuery(provider.label); setIsOpen(false); }}
        className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-teal-50"
      >{provider.label}</button>) : <p className="px-3 py-2 text-sm text-slate-500">Aucun prestataire correspondant.</p>}
    </div> : null}
  </div>;
}

function ServiceCells({ row }: { row: ServiceRow }) {
  return <>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceProvider}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceType}</td>
    <td className="whitespace-nowrap px-5 py-4">{formatDateTime(row.date)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.place ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.invoiceReference === null ? "—" : formatBillingReference("invoice", row.invoiceReference)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.settlementId === null ? "—" : row.settlementSettled ? "Réglée" : "Non Réglée"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.observation ?? "—"}</td>
  </>;
}

function serviceDraftFromRow(row: ServiceRow): ServiceDraft {
  return {
    serviceTypeId: String(row.serviceTypeId),
    serviceProviderId: String(row.serviceProviderId),
    date: toDateTimeInputValue(row.date),
    place: row.place ?? "",
    observation: row.observation ?? "",
    paymentAmount: String(row.paymentAmount),
    billingAmount: String(row.billingAmount),
    taxRate: String(row.taxRate),
  };
}

function createServiceDraft(): ServiceDraft {
  return {
    serviceTypeId: "",
    serviceProviderId: "",
    date: toDateTimeInputValue(new Date()),
    place: "",
    observation: "",
    paymentAmount: "0",
    billingAmount: "0",
    taxRate: "0",
  };
}

function serviceValues(draft: ServiceDraft) {
  return {
    serviceTypeId: Number(draft.serviceTypeId),
    serviceProviderId: Number(draft.serviceProviderId),
    date: new Date(draft.date),
    place: draft.place || null,
    observation: draft.observation || null,
    paymentAmount: Number(draft.paymentAmount),
    billingAmount: Number(draft.billingAmount),
    taxRate: Number(draft.taxRate),
  };
}
