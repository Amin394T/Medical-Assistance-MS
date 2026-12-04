"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, SquarePen, SquarePlus, Trash2, X } from "lucide-react";

import { createMedicalCertificate, deleteMedicalCertificate, listRecordMedicalCertificatesPage, updateMedicalCertificate } from "@/db/actions/medicalCertificates";
import { createRecordMedicalService, deleteMedicalService, listRecordMedicalServicesPage, updateMedicalService } from "@/db/actions/medicalServices";
import { formatBillingReference } from "@/app/_lib/billing-reference";
import { formatDate, toDateInputValue } from "@/app/_lib/date-format";
import { omitKey } from "@/app/_lib/object-utils";
import { notify, notifyError } from "@/app/_lib/notifications";
import { SortIcon } from "@/app/_components/sort-icon";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";

type ServicePage = Awaited<ReturnType<typeof listRecordMedicalServicesPage>>;
type CertificatePage = Awaited<ReturnType<typeof listRecordMedicalCertificatesPage>>;
type ServiceRow = ServicePage["rows"][number];
type CertificateRow = CertificatePage["rows"][number];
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
type CertificateDraft = {
  type: string;
  serviceProviderId: string;
  compensationRate: string;
  dayCount: string;
  startDate: string;
  endDate: string;
  observation: string;
};
type SortState = { key: string; desc: boolean };

const serviceColumns = [
  ["serviceType", "Type de Service"],
  ["serviceProvider", "Prestataire"],
  ["date", "Date"],
  ["place", "Lieu"],
  ["invoiceReference", "Facture"],
  ["settlementSettled", "Règlement"],
  ["observation", "Observation"],
] as const;

const certificateColumns = [
  ["type", "Type"],
  ["serviceProvider", "Prestataire"],
  ["compensationRate", "Taux d'Indemnisation"],
  ["dayCount", "Nombre de Jours"],
  ["startDate", "Date de Début"],
  ["endDate", "Date de Fin"],
  ["observation", "Observation"],
] as const;

const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function MedicalRecordDetailsTables({ recordId, services: initialServices, certificates: initialCertificates, serviceTypes, providers }: {
  recordId: number;
  services: ServicePage;
  certificates: CertificatePage;
  serviceTypes: ServiceTypeOption[];
  providers: ProviderOption[];
}) {
  const router = useRouter();
  const [services, setServices] = useState(initialServices);
  const [certificates, setCertificates] = useState(initialCertificates);
  const [serviceSort, setServiceSort] = useState<SortState>({ key: initialServices.sort, desc: initialServices.sortDesc });
  const [certificateSort, setCertificateSort] = useState<SortState>({ key: initialCertificates.sort, desc: initialCertificates.sortDesc });
  const [servicesLoading, setServicesLoading] = useState(false);
  const [certificatesLoading, setCertificatesLoading] = useState(false);
  const [serviceDrafts, setServiceDrafts] = useState<Record<number, ServiceDraft>>({});
  const [certificateDrafts, setCertificateDrafts] = useState<Record<number, CertificateDraft>>({});
  const [deletingServiceIds, setDeletingServiceIds] = useState<number[]>([]);
  const [deletingCertificateIds, setDeletingCertificateIds] = useState<number[]>([]);
  const [newService, setNewService] = useState<ServiceDraft | null>(null);
  const [newCertificate, setNewCertificate] = useState<CertificateDraft | null>(null);
  const [savingService, setSavingService] = useState<number | "new" | null>(null);
  const [savingCertificate, setSavingCertificate] = useState<number | "new" | null>(null);

  const loadServices = async (page: number, sort = serviceSort) => {
    setServicesLoading(true);
    try {
      setServices(await listRecordMedicalServicesPage(recordId, { page, sort: sort.key, sortDesc: sort.desc }));
    } catch (error) {
      notifyError(error, "Medical services could not be loaded.");
    } finally {
      setServicesLoading(false);
    }
  };
  const loadCertificates = async (page: number, sort = certificateSort) => {
    setCertificatesLoading(true);
    try {
      setCertificates(await listRecordMedicalCertificatesPage(recordId, { page, sort: sort.key, sortDesc: sort.desc }));
    } catch (error) {
      notifyError(error, "Medical certificates could not be loaded.");
    } finally {
      setCertificatesLoading(false);
    }
  };
  const updateServiceSort = (sort: SortState) => {
    setServiceSort(sort);
    void loadServices(1, sort);
  };
  const updateCertificateSort = (sort: SortState) => {
    setCertificateSort(sort);
    void loadCertificates(1, sort);
  };

  const saveService = async (row?: ServiceRow) => {
    const key = row?.id ?? "new";
    const draft = row ? serviceDrafts[row.id] : newService;
    if (!draft) return;
    setSavingService(key);
    try {
      if (row && deletingServiceIds.includes(row.id)) {
        await deleteMedicalService(row.id);
        notify("Service deleted.");
      } else {
        const values = serviceValues(draft);
        if (row) await updateMedicalService(row.id, values);
        else await createRecordMedicalService(recordId, values);
        notify(row ? "Service updated." : "Service created.");
      }
      if (row) {
        setServiceDrafts((current) => omitKey(current, row.id));
        setDeletingServiceIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewService(null);
      }
      await loadServices(services.page);
      router.refresh();
    } catch (error) {
      notifyError(error, "The service could not be saved.");
    } finally {
      setSavingService(null);
    }
  };

  const saveCertificate = async (row?: CertificateRow) => {
    const key = row?.id ?? "new";
    const draft = row ? certificateDrafts[row.id] : newCertificate;
    if (!draft) return;
    setSavingCertificate(key);
    try {
      if (row && deletingCertificateIds.includes(row.id)) {
        await deleteMedicalCertificate(row.id);
        notify("Medical certificate deleted.");
      } else {
        const values = certificateValues(draft);
        if (row) await updateMedicalCertificate(row.id, { id: row.id, ...values });
        else await createMedicalCertificate(recordId, values);
        notify(row ? "Medical certificate updated." : "Medical certificate created.");
      }
      if (row) {
        setCertificateDrafts((current) => omitKey(current, row.id));
        setDeletingCertificateIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewCertificate(null);
      }
      await loadCertificates(certificates.page);
      router.refresh();
    } catch (error) {
      notifyError(error, "The medical certificate could not be saved.");
    } finally {
      setSavingCertificate(null);
    }
  };

  return <div className="space-y-8">
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-4 px-5 py-5">
        <h2 className="text-xl font-bold text-teal-800">Services Médicaux</h2>
        <button type="button" onClick={() => setNewService(createServiceDraft(serviceTypes))} disabled={newService !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Créer un Service</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{serviceColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={serviceSort} sortKey={key} onSort={updateServiceSort} /></th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {newService ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={savingService === "new"} onSave={() => void saveService()} onCancel={() => setNewService(null)} /></td><ServiceFields draft={newService} types={serviceTypes} providers={providers} onChange={(patch) => setNewService((current) => current ? { ...current, ...patch } : current)} /></tr> : null}
            {services.rows.length ? services.rows.map((row) => {
              const draft = serviceDrafts[row.id];
              const deleting = deletingServiceIds.includes(row.id);
              const values = draft ?? serviceDraftFromRow(row);
              return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
                <td className="whitespace-nowrap px-5 py-3 align-middle">{draft
                  ? <ActionButtons saving={savingService === row.id} onSave={() => void saveService(row)} onCancel={() => { setServiceDrafts((current) => omitKey(current, row.id)); setDeletingServiceIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingServiceIds((current) => [...current, row.id])} deleting={deleting} />
                  : <button type="button" title="Modifier" onClick={() => setServiceDrafts((current) => ({ ...current, [row.id]: serviceDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</td>
                {draft ? <ServiceFields draft={values} types={serviceTypes} providers={providers} onChange={(patch) => setServiceDrafts((current) => ({ ...current, [row.id]: { ...values, ...patch } }))} /> : <ServiceCells row={row} />}
              </tr>;
            }) : !newService ? <tr><td colSpan={serviceColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">Aucun Service Médical.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <ClientServerPagination page={services.page} pageSize={services.pageSize} totalCount={services.totalCount} pending={servicesLoading} onPageChange={(page) => void loadServices(page)} />
    </section>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-4 px-5 py-5">
        <h2 className="text-xl font-bold text-teal-800">Certificats Médicaux</h2>
        <button type="button" onClick={() => setNewCertificate(createCertificateDraft())} disabled={newCertificate !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Créer un Certificat</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{certificateColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={certificateSort} sortKey={key} onSort={updateCertificateSort} /></th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {newCertificate ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={savingCertificate === "new"} onSave={() => void saveCertificate()} onCancel={() => setNewCertificate(null)} /></td><CertificateFields draft={newCertificate} providers={providers} onChange={(patch) => setNewCertificate((current) => current ? { ...current, ...patch } : current)} /></tr> : null}
            {certificates.rows.length ? certificates.rows.map((row) => {
              const draft = certificateDrafts[row.id];
              const deleting = deletingCertificateIds.includes(row.id);
              const values = draft ?? certificateDraftFromRow(row);
              return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
                <td className="whitespace-nowrap px-5 py-3 align-middle">{draft
                  ? <ActionButtons saving={savingCertificate === row.id} onSave={() => void saveCertificate(row)} onCancel={() => { setCertificateDrafts((current) => omitKey(current, row.id)); setDeletingCertificateIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingCertificateIds((current) => [...current, row.id])} deleting={deleting} />
                  : <button type="button" title="Modifier" onClick={() => setCertificateDrafts((current) => ({ ...current, [row.id]: certificateDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</td>
                {draft ? <CertificateFields draft={values} providers={providers} onChange={(patch) => setCertificateDrafts((current) => ({ ...current, [row.id]: { ...values, ...patch } }))} /> : <CertificateCells row={row} />}
              </tr>;
            }) : !newCertificate ? <tr><td colSpan={certificateColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">Aucun Certificat Médical.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <ClientServerPagination page={certificates.page} pageSize={certificates.pageSize} totalCount={certificates.totalCount} pending={certificatesLoading} onPageChange={(page) => void loadCertificates(page)} />
    </section>
  </div>;
}

function ServiceFields({ draft, types, providers, onChange }: { draft: ServiceDraft; types: ServiceTypeOption[]; providers: ProviderOption[]; onChange: (patch: Partial<ServiceDraft>) => void }) {
  const selectedType = types.find((type) => String(type.id) === draft.serviceTypeId);
  const availableProviders = selectedType ? providers.filter((provider) => provider.profile === selectedType.targetProfile) : [];
  return <>
    <td className="px-3 py-3"><select required value={draft.serviceTypeId} onChange={(event) => {
      const type = types.find(({ id }) => String(id) === event.target.value);
      const nextProviders = type ? providers.filter((provider) => provider.profile === type.targetProfile) : [];
      onChange({ serviceTypeId: event.target.value, serviceProviderId: nextProviders[0] ? String(nextProviders[0].id) : "" });
    }} className={inputClass}><option value="">Sélectionnez un Type</option>{types.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}</select></td>
    <td className="px-3 py-3"><select required value={draft.serviceProviderId} onChange={(event) => onChange({ serviceProviderId: event.target.value })} className={inputClass}><option value="">Sélectionnez un Prestataire</option>{availableProviders.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></td>
    <td className="px-3 py-3"><input type="date" required value={draft.date} onChange={(event) => onChange({ date: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input value={draft.place} onChange={(event) => onChange({ place: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3 text-slate-500">Attribuée automatiquement</td>
    <td className="px-3 py-3 text-slate-500">Attribué automatiquement</td>
    <td className="px-3 py-3"><input value={draft.observation} onChange={(event) => onChange({ observation: event.target.value })} className={inputClass} /></td>
  </>;
}

function ServiceCells({ row }: { row: ServiceRow }) {
  return <>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceType}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceProvider}</td>
    <td className="whitespace-nowrap px-5 py-4">{formatDate(row.date)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.place ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.invoiceReference === null ? "—" : formatBillingReference("invoice", row.invoiceReference)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.settlementId === null ? "—" : row.settlementSettled ? "Réglé" : "Non Réglé"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.observation ?? "—"}</td>
  </>;
}

function CertificateFields({ draft, providers, onChange }: { draft: CertificateDraft; providers: ProviderOption[]; onChange: (patch: Partial<CertificateDraft>) => void }) {
  return <>
    <td className="px-3 py-3"><select required value={draft.type} onChange={(event) => onChange({ type: event.target.value })} className={inputClass}><option value="">Sélectionnez un Type</option>{certificateTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td>
    <td className="px-3 py-3"><select value={draft.serviceProviderId} onChange={(event) => onChange({ serviceProviderId: event.target.value })} className={inputClass}><option value="">Aucun</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></td>
    <td className="px-3 py-3"><input type="number" min="0" step="0.01" value={draft.compensationRate} onChange={(event) => onChange({ compensationRate: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input type="number" min="0" step="1" required value={draft.dayCount} onChange={(event) => onChange({ dayCount: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input type="date" value={draft.startDate} onChange={(event) => onChange({ startDate: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input type="date" value={draft.endDate} onChange={(event) => onChange({ endDate: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input value={draft.observation} onChange={(event) => onChange({ observation: event.target.value })} className={inputClass} /></td>
  </>;
}

function CertificateCells({ row }: { row: CertificateRow }) {
  const typeLabel = certificateTypes.find(([value]) => value === row.type)?.[1] ?? row.type;
  return <>
    <td className="whitespace-nowrap px-5 py-4">{typeLabel}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceProvider ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.compensationRate ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.dayCount}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.startDate ? formatDate(row.startDate) : "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.endDate ? formatDate(row.endDate) : "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.observation ?? "—"}</td>
  </>;
}

function ActionButtons({ saving, onSave, onCancel, onDelete, deleting }: { saving: boolean; onSave: () => void; onCancel: () => void; onDelete?: () => void; deleting?: boolean }) {
  return <div className="flex items-center gap-2">
    <button type="button" title="Enregistrer" onClick={onSave} disabled={saving} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button>
    {onDelete ? <button type="button" title="Supprimer" onClick={onDelete} disabled={saving || deleting} className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button> : null}
    <button type="button" title="Annuler" onClick={onCancel} disabled={saving} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-50"><X className="h-4 w-4" /></button>
  </div>;
}

function SortButton({ label, sort, sortKey, onSort }: { label: string; sort: SortState; sortKey: string; onSort: (state: SortState) => void }) {
  const direction = sort.key === sortKey ? sort.desc ? "desc" : "asc" : false;
  return <button type="button" onClick={() => onSort({ key: sortKey, desc: sort.key === sortKey ? !sort.desc : false })} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600">{label}<SortIcon direction={direction} /></button>;
}

function serviceDraftFromRow(row: ServiceRow): ServiceDraft {
  return {
    serviceTypeId: String(row.serviceTypeId),
    serviceProviderId: String(row.serviceProviderId),
    date: toDateInputValue(row.date),
    place: row.place ?? "",
    observation: row.observation ?? "",
    paymentAmount: String(row.paymentAmount),
    billingAmount: String(row.billingAmount),
    taxRate: String(row.taxRate),
  };
}

function createServiceDraft(types: ServiceTypeOption[]): ServiceDraft {
  const type = types[0];
  return {
    serviceTypeId: type ? String(type.id) : "",
    serviceProviderId: "",
    date: toDateInputValue(new Date()),
    place: "",
    observation: "",
    paymentAmount: type ? String(type.paymentAmount ?? 0) : "0",
    billingAmount: type ? String(type.billingAmount ?? 0) : "0",
    taxRate: type ? String(type.taxRate ?? 0) : "0",
  };
}

function serviceValues(draft: ServiceDraft) {
  return {
    serviceTypeId: Number(draft.serviceTypeId),
    serviceProviderId: Number(draft.serviceProviderId),
    date: new Date(`${draft.date}T00:00:00`),
    place: draft.place || null,
    observation: draft.observation || null,
    paymentAmount: Number(draft.paymentAmount),
    billingAmount: Number(draft.billingAmount),
    taxRate: Number(draft.taxRate),
  };
}

function certificateDraftFromRow(row: CertificateRow): CertificateDraft {
  return {
    type: row.type,
    serviceProviderId: row.serviceProviderId === null ? "" : String(row.serviceProviderId),
    compensationRate: row.compensationRate === null ? "" : String(row.compensationRate),
    dayCount: String(row.dayCount),
    startDate: row.startDate ? toDateInputValue(row.startDate) : "",
    endDate: row.endDate ? toDateInputValue(row.endDate) : "",
    observation: row.observation ?? "",
  };
}

function createCertificateDraft(): CertificateDraft {
  return { type: "", serviceProviderId: "", compensationRate: "", dayCount: "0", startDate: "", endDate: "", observation: "" };
}

function certificateValues(draft: CertificateDraft) {
  return {
    type: draft.type as CertificateRow["type"],
    serviceProviderId: draft.serviceProviderId ? Number(draft.serviceProviderId) : null,
    compensationRate: draft.compensationRate === "" ? null : Number(draft.compensationRate),
    dayCount: Number(draft.dayCount),
    startDate: draft.startDate ? new Date(`${draft.startDate}T00:00:00`) : null,
    endDate: draft.endDate ? new Date(`${draft.endDate}T00:00:00`) : null,
    observation: draft.observation || null,
  };
}

const certificateTypes = [
  ["INIT", "Initial"], ["PROL", "Prolongation"], ["AGGR", "Aggravation"],
  ["ABLA", "Ablation"], ["RECO", "Guérison"], ["WORK", "Reprise"], ["RELA", "Rechute"],
] as const;
