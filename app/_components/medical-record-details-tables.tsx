"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronsUpDown, Save, SquarePen, SquarePlus, Trash2, X } from "lucide-react";

import { createMedicalCertificate, deleteMedicalCertificate, updateMedicalCertificate } from "@/db/actions/medicalCertificates";
import type { listRecordMedicalCertificates } from "@/db/actions/medicalCertificates";
import { createRecordMedicalService, deleteMedicalService, updateMedicalService } from "@/db/actions/medicalServices";
import type { listRecordMedicalServices } from "@/db/actions/medicalServices";
import { formatDate } from "@/app/_lib/date-format";
import { notify, notifyError } from "@/app/_lib/notifications";

type ServiceRow = Awaited<ReturnType<typeof listRecordMedicalServices>>[number];
type CertificateRow = Awaited<ReturnType<typeof listRecordMedicalCertificates>>[number];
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
  ["serviceType", "Service Type"],
  ["serviceProvider", "Provider"],
  ["date", "Date"],
  ["place", "Place"],
  ["invoiceReference", "Invoice"],
  ["settlementSettled", "Settlement"],
  ["observation", "Observation"],
] as const;

const certificateColumns = [
  ["type", "Type"],
  ["serviceProvider", "Service Provider"],
  ["compensationRate", "Compensation Rate"],
  ["dayCount", "Day Count"],
  ["startDate", "Start Date"],
  ["endDate", "End Date"],
  ["observation", "Observation"],
] as const;

const inputClass = "h-9 w-full min-w-32 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function MedicalRecordDetailsTables({ recordId, services, certificates, serviceTypes, providers }: {
  recordId: number;
  services: ServiceRow[];
  certificates: CertificateRow[];
  serviceTypes: ServiceTypeOption[];
  providers: ProviderOption[];
}) {
  const router = useRouter();
  const [serviceSort, setServiceSort] = useState<SortState>({ key: "date", desc: false });
  const [certificateSort, setCertificateSort] = useState<SortState>({ key: "startDate", desc: false });
  const [serviceDrafts, setServiceDrafts] = useState<Record<number, ServiceDraft>>({});
  const [certificateDrafts, setCertificateDrafts] = useState<Record<number, CertificateDraft>>({});
  const [deletingServiceIds, setDeletingServiceIds] = useState<number[]>([]);
  const [deletingCertificateIds, setDeletingCertificateIds] = useState<number[]>([]);
  const [newService, setNewService] = useState<ServiceDraft | null>(null);
  const [newCertificate, setNewCertificate] = useState<CertificateDraft | null>(null);
  const [savingService, setSavingService] = useState<number | "new" | null>(null);
  const [savingCertificate, setSavingCertificate] = useState<number | "new" | null>(null);

  const sortedServices = useMemo(() => sortRows(services, serviceSort), [services, serviceSort]);
  const sortedCertificates = useMemo(() => sortRows(certificates, certificateSort), [certificates, certificateSort]);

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
        setServiceDrafts((current) => omit(current, row.id));
        setDeletingServiceIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewService(null);
      }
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
        setCertificateDrafts((current) => omit(current, row.id));
        setDeletingCertificateIds((current) => current.filter((id) => id !== row.id));
      } else {
        setNewCertificate(null);
      }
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
        <h2 className="text-xl font-bold text-teal-800">Medical Services</h2>
        <button type="button" onClick={() => setNewService(createServiceDraft(serviceTypes))} disabled={newService !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Create Service</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{serviceColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={serviceSort} sortKey={key} onSort={setServiceSort} /></th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {newService ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={savingService === "new"} onSave={() => void saveService()} onCancel={() => setNewService(null)} /></td><ServiceFields draft={newService} types={serviceTypes} providers={providers} onChange={(patch) => setNewService((current) => current ? { ...current, ...patch } : current)} /></tr> : null}
            {sortedServices.length ? sortedServices.map((row) => {
              const draft = serviceDrafts[row.id];
              const deleting = deletingServiceIds.includes(row.id);
              const values = draft ?? serviceDraftFromRow(row);
              return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
                <td className="whitespace-nowrap px-5 py-3 align-middle"><div className="flex gap-2">{draft
                  ? <ActionButtons saving={savingService === row.id} onSave={() => void saveService(row)} onCancel={() => { setServiceDrafts((current) => omit(current, row.id)); setDeletingServiceIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingServiceIds((current) => [...current, row.id])} deleting={deleting} />
                  : <button type="button" title="Edit" onClick={() => setServiceDrafts((current) => ({ ...current, [row.id]: serviceDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</div></td>
                {draft ? <ServiceFields draft={values} types={serviceTypes} providers={providers} onChange={(patch) => setServiceDrafts((current) => ({ ...current, [row.id]: { ...values, ...patch } }))} /> : <ServiceCells row={row} />}
              </tr>;
            }) : !newService ? <tr><td colSpan={serviceColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">No medical services.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </section>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-4 px-5 py-5">
        <h2 className="text-xl font-bold text-teal-800">Medical Certificates</h2>
        <button type="button" onClick={() => setNewCertificate(createCertificateDraft())} disabled={newCertificate !== null} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"><SquarePlus className="h-3.5 w-3.5" />Create Certificate</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3" />{certificateColumns.map(([key, label]) => <th key={key} className="whitespace-nowrap px-5 py-3 font-semibold"><SortButton label={label} sort={certificateSort} sortKey={key} onSort={setCertificateSort} /></th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {newCertificate ? <tr className="bg-teal-50/50"><td className="px-5 py-3"><ActionButtons saving={savingCertificate === "new"} onSave={() => void saveCertificate()} onCancel={() => setNewCertificate(null)} /></td><CertificateFields draft={newCertificate} providers={providers} onChange={(patch) => setNewCertificate((current) => current ? { ...current, ...patch } : current)} /></tr> : null}
            {sortedCertificates.length ? sortedCertificates.map((row) => {
              const draft = certificateDrafts[row.id];
              const deleting = deletingCertificateIds.includes(row.id);
              const values = draft ?? certificateDraftFromRow(row);
              return <tr key={row.id} className={`transition-colors hover:bg-teal-50/40 ${deleting ? "bg-rose-50 text-rose-800" : ""}`}>
                <td className="whitespace-nowrap px-5 py-3 align-middle"><div className="flex gap-2">{draft
                  ? <ActionButtons saving={savingCertificate === row.id} onSave={() => void saveCertificate(row)} onCancel={() => { setCertificateDrafts((current) => omit(current, row.id)); setDeletingCertificateIds((current) => current.filter((id) => id !== row.id)); }} onDelete={() => setDeletingCertificateIds((current) => [...current, row.id])} deleting={deleting} />
                  : <button type="button" title="Edit" onClick={() => setCertificateDrafts((current) => ({ ...current, [row.id]: certificateDraftFromRow(row) }))} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-teal-300 hover:text-teal-700"><SquarePen className="h-4 w-4" /></button>}</div></td>
                {draft ? <CertificateFields draft={values} providers={providers} onChange={(patch) => setCertificateDrafts((current) => ({ ...current, [row.id]: { ...values, ...patch } }))} /> : <CertificateCells row={row} />}
              </tr>;
            }) : !newCertificate ? <tr><td colSpan={certificateColumns.length + 1} className="px-5 py-12 text-center text-sm text-slate-500">No medical certificates.</td></tr> : null}
          </tbody>
        </table>
      </div>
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
    }} className={inputClass}><option value="">Select type</option>{types.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}</select></td>
    <td className="px-3 py-3"><select required value={draft.serviceProviderId} onChange={(event) => onChange({ serviceProviderId: event.target.value })} className={inputClass}><option value="">Select provider</option>{availableProviders.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></td>
    <td className="px-3 py-3"><input type="date" required value={draft.date} onChange={(event) => onChange({ date: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3"><input value={draft.place} onChange={(event) => onChange({ place: event.target.value })} className={inputClass} /></td>
    <td className="px-3 py-3 text-slate-500">Set automatically</td>
    <td className="px-3 py-3 text-slate-500">Set automatically</td>
    <td className="px-3 py-3"><input value={draft.observation} onChange={(event) => onChange({ observation: event.target.value })} className={inputClass} /></td>
  </>;
}

function ServiceCells({ row }: { row: ServiceRow }) {
  return <>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceType}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.serviceProvider}</td>
    <td className="whitespace-nowrap px-5 py-4">{formatDate(row.date)}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.place ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.invoiceReference ?? "—"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.settlementId === null ? "—" : row.settlementSettled ? "Settled" : "Not settled"}</td>
    <td className="whitespace-nowrap px-5 py-4">{row.observation ?? "—"}</td>
  </>;
}

function CertificateFields({ draft, providers, onChange }: { draft: CertificateDraft; providers: ProviderOption[]; onChange: (patch: Partial<CertificateDraft>) => void }) {
  return <>
    <td className="px-3 py-3"><select required value={draft.type} onChange={(event) => onChange({ type: event.target.value })} className={inputClass}><option value="">Select type</option>{certificateTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td>
    <td className="px-3 py-3"><select value={draft.serviceProviderId} onChange={(event) => onChange({ serviceProviderId: event.target.value })} className={inputClass}><option value="">None</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></td>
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
  return <>
    <button type="button" title="Save" onClick={onSave} disabled={saving} className="rounded-md bg-teal-700 p-1.5 text-white hover:bg-teal-800 disabled:opacity-50"><Save className="h-4 w-4" /></button>
    {onDelete ? <button type="button" title="Delete" onClick={onDelete} disabled={saving || deleting} className="rounded-md border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button> : null}
    <button type="button" title="Cancel" onClick={onCancel} disabled={saving} className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-50"><X className="h-4 w-4" /></button>
  </>;
}

function SortButton({ label, sort, sortKey, onSort }: { label: string; sort: SortState; sortKey: string; onSort: (state: SortState) => void }) {
  const direction = sort.key === sortKey ? sort.desc : false;
  const Icon = sort.key !== sortKey ? ChevronsUpDown : direction ? ArrowDown : ArrowUp;
  return <button type="button" onClick={() => onSort({ key: sortKey, desc: sort.key === sortKey ? !sort.desc : false })} className="inline-flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-teal-600">{label}<Icon className={`h-3.5 w-3.5 ${sort.key !== sortKey ? "text-slate-300" : ""}`} /></button>;
}

function serviceDraftFromRow(row: ServiceRow): ServiceDraft {
  return {
    serviceTypeId: String(row.serviceTypeId),
    serviceProviderId: String(row.serviceProviderId),
    date: dateInput(row.date),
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
    date: dateInput(new Date()),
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
    startDate: row.startDate ? dateInput(row.startDate) : "",
    endDate: row.endDate ? dateInput(row.endDate) : "",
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

function sortRows<T extends Record<string, unknown>>(rows: T[], sort: SortState) {
  return [...rows].sort((left, right) => compareValues(left[sort.key], right[sort.key]) * (sort.desc ? -1 : 1));
}

function compareValues(left: unknown, right: unknown) {
  if (left instanceof Date && right instanceof Date) return left.getTime() - right.getTime();
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left ?? "").localeCompare(String(right ?? ""), undefined, { numeric: true, sensitivity: "base" });
}

function dateInput(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function omit<T>(record: Record<number, T>, key: number): Record<number, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

const certificateTypes = [
  ["INIT", "Initial"], ["PROL", "Prolongation"], ["AGGR", "Aggravation"],
  ["ABLA", "Ablation"], ["RECO", "Recovery"], ["WORK", "Return"], ["RELA", "Relapse"],
] as const;
