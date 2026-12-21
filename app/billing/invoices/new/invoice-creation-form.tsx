"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createInvoice, listUninvoicedServicesPage } from "@/db/actions/invoices";
import { formatDate } from "@/app/_library/date-format";
import { formatMedicalRecordReference } from "@/app/_library/medical-record-reference";
import { notify, notifyError } from "@/app/_library/notifications";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";

type RecordOption = { id: number; reference: number; type: "AT" | "MD" | "VP" | "SS" | "MP"; victimFirstName: string | null; victimLastName: string | null };
type ServiceRow = Awaited<ReturnType<typeof listUninvoicedServicesPage>>["rows"][number];
type ServiceDraft = ServiceRow & { selected: boolean };

export function InvoiceCreationForm({ records }: { records: RecordOption[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<RecordOption | null>(null);
  const [services, setServices] = useState<ServiceDraft[]>([]);
  const [servicePage, setServicePage] = useState({ page: 1, pageSize: 25, totalCount: 0 });
  const [selectedServices, setSelectedServices] = useState<Record<number, ServiceDraft>>({});
  const [loadingServices, setLoadingServices] = useState(false);
  const [pending, setPending] = useState(false);
  const matches = records.filter((record) => `${formatMedicalRecordReference(record.type, record.reference)} ${record.victimFirstName ?? ""} ${record.victimLastName ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 10);
  const isOptionsOpen = Boolean(query.trim() && !selectedRecord);

  const selectRecord = async (record: RecordOption) => {
    setSelectedRecord(record);
    setQuery(formatMedicalRecordReference(record.type, record.reference));
    setSelectedServices({});
    await loadServices(record.id, 1);
  };

  const loadServices = async (recordId: number, page: number) => {
    setLoadingServices(true);
    try {
      const result = await listUninvoicedServicesPage(recordId, { page });
      setServicePage({ page: result.page, pageSize: result.pageSize, totalCount: result.totalCount });
      setServices(result.rows.map((service) => ({ ...service, selected: Boolean(selectedServices[service.id]) })));
    } catch (caught) {
      notifyError(caught, "Les prestations de ce dossier n'ont pas pu être chargées.");
      setServices([]);
      setServicePage({ page: 1, pageSize: 25, totalCount: 0 });
    } finally {
      setLoadingServices(false);
    }
  };

  const updateService = (id: number, patch: Partial<ServiceDraft>) => {
    const updated = services.find((service) => service.id === id);
    if (!updated) return;
    const next = { ...updated, ...patch };
    setServices((current) => current.map((service) => service.id === id ? next : service));
    setSelectedServices((current) => {
      if (patch.selected === false) {
        const remaining = { ...current };
        delete remaining[id];
        return remaining;
      }
      return patch.selected === true || current[id] ? { ...current, [id]: next } : current;
    });
  };

  const submit = async () => {
    if (!selectedRecord) return;
    const selected = Object.values(selectedServices);
    setPending(true);
    try {
      await createInvoice(selectedRecord.id, selected.map(({ id, paymentAmount, billingAmount, taxRate }) => ({ id, paymentAmount, billingAmount, taxRate })));
      notify("Facture créée.");
      router.push("/billing/invoices");
      router.refresh();
    } catch (caught) {
      notifyError(caught, "La facture n'a pas pu être créée.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-5">
          <h2 className="text-xl font-bold text-teal-800">Prestations Médicales</h2>
          <label className="relative block w-full max-w-sm">
            <span className="mb-2 block text-sm font-semibold text-slate-700">Dossier Médical</span>
            <input value={query} onChange={(event) => { setQuery(event.target.value); setSelectedRecord(null); setServices([]); }} placeholder="Rechercher une référence ou une victime" className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100" />
            {!records.length ? <span className="mt-2 block text-sm text-slate-500">Aucun dossier avec une police d&apos;assurance et un certificat n&apos;est disponible pour la facturation.</span> : null}
            {isOptionsOpen ? <div id="invoice-record-options" className="absolute inset-x-0 top-full z-20 max-h-56 overflow-y-auto border border-slate-200 bg-white shadow-lg">
            {matches.length ? matches.map((record) => <button key={record.id} type="button" onClick={() => void selectRecord(record)} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-teal-50">
              <span className="font-semibold">{formatMedicalRecordReference(record.type, record.reference)}</span>
              <span className="ml-2 text-slate-500">{[record.victimFirstName, record.victimLastName].filter(Boolean).join(" ")}</span>
            </button>) : <p className="px-3 py-3 text-sm text-slate-500">Aucun dossier correspondant.</p>}
            </div> : null}
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-220 border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500"><tr>
            <th className="whitespace-nowrap px-5 py-3 font-semibold">Sélectionner</th><th className="whitespace-nowrap px-5 py-3 font-semibold">Type de Prestation</th><th className="whitespace-nowrap px-5 py-3 font-semibold">Prestataire</th><th className="whitespace-nowrap px-5 py-3 font-semibold">Date</th>
            <th className="whitespace-nowrap px-5 py-3 font-semibold">Montant à Payer</th><th className="whitespace-nowrap px-5 py-3 font-semibold">Montant à Facturer</th><th className="whitespace-nowrap px-5 py-3 font-semibold">Taux de Taxe</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">{services.map((service) => <tr key={service.id} className="transition-colors hover:bg-teal-50/40">
            <td className="px-5 py-4"><input type="checkbox" checked={service.selected} onChange={(event) => updateService(service.id, { selected: event.target.checked })} className="h-4 w-4 accent-teal-700" /></td>
            <td className="whitespace-nowrap px-5 py-4">{service.serviceType}</td><td className="whitespace-nowrap px-5 py-4">{service.provider}</td><td className="whitespace-nowrap px-5 py-4">{formatDate(service.date)}</td>
            {(["paymentAmount", "billingAmount", "taxRate"] as const).map((field) => <td key={field} className="px-5 py-4"><input type="number" min="0" step="0.01" value={service[field]} onChange={(event) => updateService(service.id, { [field]: Number(event.target.value) })} className="h-9 w-28 rounded-md border border-slate-200 px-2 text-right" /></td>)}
          </tr>)}
          {!services.length ? <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">{loadingServices ? "Chargement des Prestations..." : selectedRecord ? "Aucune prestation non facturée pour ce dossier." : "Sélectionnez un dossier médical pour afficher les prestations non facturées."}</td></tr> : null}
          </tbody>
        </table>
        </div>
        <ClientServerPagination page={servicePage.page} pageSize={servicePage.pageSize} totalCount={servicePage.totalCount} pending={loadingServices} onPageChange={(page) => selectedRecord && void loadServices(selectedRecord.id, page)} />
      </section>
      <div className="flex justify-end">
        <button type="button" onClick={() => void submit()} disabled={pending || loadingServices || !selectedRecord || !Object.keys(selectedServices).length} className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">{pending ? "Création..." : "Confirmer la Facture"}</button>
      </div>
    </div>
  );
}
