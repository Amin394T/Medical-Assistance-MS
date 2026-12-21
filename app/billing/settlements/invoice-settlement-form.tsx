"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  createInvoiceSettlement,
  deleteInvoiceSettlement,
  listInvoiceSettlementServicesPage,
  listSettlementServicesPage,
  updateInvoiceSettlement,
} from "@/db/actions/invoiceSettlements";
import { formatDate, toDateInputValue } from "@/app/_library/date-format";
import { notify, notifyError } from "@/app/_library/notifications";
import { paymentModes } from "@/app/_library/payment-modes";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";

type ProviderOption = { id: number; label: string };
type ServiceOption = {
  id: number;
  serviceType: string;
  serviceProviderId: number;
  serviceProvider: string;
  date: Date;
  paymentAmount: number;
  billingAmount: number;
  taxRate: number;
  settlementId?: number | null;
};
type SettlementValue = {
  id: number;
  reference: number;
  serviceProviderId: number;
  receptionDate: Date | null;
  totalAmount: number;
  paymentMode: "CHQ" | "VRM" | "CSH" | null;
  paymentReference: string | null;
  bank: string | null;
  settled: boolean;
  settlementDate: Date | null;
  serviceIds: number[];
};

export function InvoiceSettlementForm({ providers, services: initialServices, servicesPage, settlement }: {
  providers: ProviderOption[];
  services: ServiceOption[];
  servicesPage?: { page: number; pageSize: number; totalCount: number };
  settlement?: SettlementValue;
}) {
  const router = useRouter();
  const [providerId, setProviderId] = useState(String(settlement?.serviceProviderId ?? ""));
  const [selectedIds, setSelectedIds] = useState<number[]>(settlement?.serviceIds ?? []);
  const [paymentMode, setPaymentMode] = useState(settlement?.paymentMode ?? "");
  const [paymentReference, setPaymentReference] = useState(settlement?.paymentReference ?? "");
  const [bank, setBank] = useState(settlement?.bank ?? "");
  const [settled, setSettled] = useState(settlement?.settled ?? false);
  const [settlementDate, setSettlementDate] = useState(settlement?.settlementDate ? toDateInputValue(settlement.settlementDate) : "");
  const [pending, setPending] = useState(false);
  const [serviceRows, setServiceRows] = useState(providerId ? initialServices : []);
  const [servicePage, setServicePage] = useState(servicesPage ?? { page: 1, pageSize: 25, totalCount: 0 });
  const [loadingServices, setLoadingServices] = useState(false);
  const [selectedServices, setSelectedServices] = useState<Record<number, ServiceOption>>({});
  const requestId = useRef(0);
  const visibleServices = serviceRows;
  const total = settlement?.totalAmount ?? Object.values(selectedServices).reduce((sum, service) => sum + service.paymentAmount, 0);

  const loadServicesPage = useCallback(async (page: number) => {
    if (!settlement && !providerId) {
      setServiceRows([]);
      setServicePage({ page: 1, pageSize: 25, totalCount: 0 });
      return;
    }
    const request = ++requestId.current;
    setLoadingServices(true);
    try {
      const result = settlement
        ? await listInvoiceSettlementServicesPage(settlement.id, { page })
        : await listSettlementServicesPage(Number(providerId), { page });
      if (request !== requestId.current) return;
      setServiceRows(result.rows);
      setServicePage({ page: result.page, pageSize: result.pageSize, totalCount: result.totalCount });
    } catch (error) {
      if (request === requestId.current) notifyError(error, "Les prestations n'ont pas pu être chargées.");
    } finally {
      if (request === requestId.current) setLoadingServices(false);
    }
  }, [providerId, settlement]);

  useEffect(() => {
    if (settlement) return;
    const timeout = window.setTimeout(() => void loadServicesPage(1), 250);
    return () => window.clearTimeout(timeout);
  }, [loadServicesPage, settlement]);

  const toggle = (service: ServiceOption, checked: boolean) => {
    setSelectedIds((ids) => checked ? [...ids, service.id] : ids.filter((value) => value !== service.id));
    setSelectedServices((current) => {
      if (checked) return { ...current, [service.id]: service };
      const next = { ...current };
      delete next[service.id];
      return next;
    });
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    try {
      const input = {
        serviceProviderId: Number(providerId),
        serviceIds: selectedIds,
        receptionDate: settlement?.receptionDate ?? new Date(),
        paymentMode: paymentMode ? paymentMode as "CHQ" | "VRM" | "CSH" : null,
        paymentReference: paymentReference || null,
        bank: bank || null,
        settled,
        settlementDate: settlementDate ? new Date(`${settlementDate}T00:00:00`) : null,
      };
      if (settlement) {
        const updated = await updateInvoiceSettlement(settlement.id, input);
        if (!updated) throw new Error("Règlement de facture introuvable.");
      } else {
        await createInvoiceSettlement(input);
      }
      notify(settlement ? "Règlement mis à jour." : "Règlement créé.");
      router.refresh();
    } catch (caught) {
      notifyError(caught, "Le règlement n'a pas pu être enregistré.");
    } finally {
      setPending(false);
    }
  };

  const remove = async () => {
    if (!settlement || settlement.settled || !window.confirm("Supprimer ce règlement ?")) return;
    setPending(true);
    try {
      const deleted = await deleteInvoiceSettlement(settlement.id);
      if (!deleted) throw new Error("Règlement de facture introuvable.");
      notify("Règlement supprimé.");
      router.push("/billing/settlements");
      router.refresh();
    } catch (caught) {
      notifyError(caught, "Le règlement n'a pas pu être supprimé.");
    } finally {
      setPending(false);
    }
  };

  return <form onSubmit={submit} className="space-y-5">
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      <label className="block"><FieldLabel>Prestataire de Soins</FieldLabel><select required value={providerId} disabled={Boolean(settlement)} onChange={(event) => { setProviderId(event.target.value); setSelectedIds([]); setSelectedServices({}); }} className={inputClass}><option value="">Sélectionner un Prestataire</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></label>
      <label className="block"><FieldLabel>Date de Réception</FieldLabel><input type="date" defaultValue={settlement?.receptionDate ? toDateInputValue(settlement.receptionDate) : toDateInputValue(new Date())} readOnly={Boolean(settlement)} className={inputClass} /></label>
      <ReadOnlyField label="Montant à Payer" value={total.toFixed(2)} />
      <label className="block"><FieldLabel>Mode de Paiement</FieldLabel><select value={paymentMode} onChange={(event) => setPaymentMode(event.target.value as typeof paymentMode)} className={inputClass}>{paymentModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></label>
      <label className="block"><FieldLabel>Référence de Paiement</FieldLabel><input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className={inputClass} /></label>
      <label className="block"><FieldLabel>Banque</FieldLabel><input value={bank} onChange={(event) => setBank(event.target.value)} className={inputClass} /></label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm font-medium text-slate-700"><input type="checkbox" checked={settled} disabled={Boolean(settlement?.settled)} onChange={(event) => setSettled(event.target.checked)} className="h-4 w-4 accent-teal-700" />Réglé</label>
      <label className="block"><FieldLabel>Date de Règlement</FieldLabel><input type="date" value={settlementDate} disabled={!settled || Boolean(settlement?.settled)} onChange={(event) => setSettlementDate(event.target.value)} className={inputClass} /></label>
      </div>
    </section>
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="px-5 py-5">
        <h2 className="text-xl font-bold text-teal-800">Prestations</h2>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-200 border-collapse text-left text-sm">
        <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500"><tr>{settlement ? null : <th className="px-5 py-3 font-semibold">Sélectionner</th>}<th className="px-5 py-3 font-semibold">Type de Prestation</th><th className="px-5 py-3 font-semibold">Prestataire</th><th className="px-5 py-3 font-semibold">Date</th><th className="px-5 py-3 font-semibold">Montant à Payer</th><th className="px-5 py-3 font-semibold">Montant à Facturer</th><th className="px-5 py-3 font-semibold">Taux de Taxe</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{visibleServices.map((service) => <tr key={service.id} className="transition-colors hover:bg-teal-50/40">
          {settlement ? null : <td className="px-5 py-4"><input type="checkbox" checked={selectedIds.includes(service.id)} onChange={(event) => toggle(service, event.target.checked)} className="h-4 w-4 accent-teal-700" /></td>}
          <td className="whitespace-nowrap px-5 py-4">{service.serviceType}</td><td className="whitespace-nowrap px-5 py-4">{service.serviceProvider}</td><td className="whitespace-nowrap px-5 py-4">{formatDate(service.date)}</td><td className="whitespace-nowrap px-5 py-4">{service.paymentAmount.toFixed(2)}</td><td className="whitespace-nowrap px-5 py-4">{service.billingAmount.toFixed(2)}</td><td className="whitespace-nowrap px-5 py-4">{service.taxRate}</td>
        </tr>)}
        {!visibleServices.length ? <tr><td colSpan={settlement ? 6 : 7} className="px-5 py-12 text-center text-sm text-slate-500">{loadingServices ? "Chargement des Prestations..." : providerId ? "Aucune prestation disponible pour ce prestataire." : "Sélectionnez un prestataire pour afficher les prestations."}</td></tr> : null}</tbody>
      </table></div>
      <ClientServerPagination page={servicePage.page} pageSize={servicePage.pageSize} totalCount={servicePage.totalCount} pending={loadingServices} onPageChange={(page) => void loadServicesPage(page)} />
    </section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {settlement && !settlement.settled ? <button type="button" onClick={() => void remove()} disabled={pending} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" />Supprimer le Règlement</button> : <span />}
      <button type="submit" disabled={pending || loadingServices || !selectedIds.length} className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">{pending ? "Enregistrement..." : settlement ? "Enregistrer les Modifications" : "Créer le Règlement"}</button>
    </div>
  </form>;
}

function ReadOnlyField({ label, value }: { label: string; value: string | number }) {
  return <div><FieldLabel>{label}</FieldLabel><div className={`${inputClass} flex items-center`}>{value}</div></div>;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-2 block text-sm font-semibold text-slate-700">{children}</span>;
}

const inputClass = "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50";
