"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  createInvoiceCollection,
  deleteInvoiceCollection,
  listAvailableCollectionInvoicesPage,
  listInvoiceCollectionInvoicesPage,
  updateInvoiceCollection,
} from "@/db/actions/invoiceCollections";
import { formatDate, toDateInputValue } from "@/app/_library/date-format";
import { formatBillingReference } from "@/app/_library/billing-reference";
import { formatMedicalRecordReference } from "@/app/_library/medical-record-reference";
import { notify, notifyError } from "@/app/_library/notifications";
import { paymentModes } from "@/app/_library/payment-modes";
import { ClientServerPagination } from "@/app/_components/client-server-pagination";

type ProviderOption = { id: number; label: string };
type InvoiceOption = {
  id: number;
  medicalRecordId: number;
  medicalRecordReference: number;
  medicalRecordType: "AT" | "MD" | "VP" | "SS" | "MP";
  reference: number;
  issueDate: Date;
  totalAmount: number;
  insuranceProviderId: number;
  insuranceProvider?: string;
};
type CollectionValue = {
  id: number;
  reference: number;
  insuranceProviderId: number;
  requestDate: Date;
  totalAmount: number;
  paymentMode: "CHQ" | "VRM" | "CSH" | null;
  paymentReference: string | null;
  bank: string | null;
  collected: boolean;
  collectionDate: Date | null;
  invoiceIds: number[];
};

type CollectionInvoiceOption = Omit<InvoiceOption, "insuranceProviderId">;

export function InvoiceCollectionForm({ providers, availableInvoices = [], availableInvoicesPage, collectionInvoices = [], collectionInvoicesPage, collection, requestDate }: {
  providers: ProviderOption[];
  availableInvoices?: InvoiceOption[];
  availableInvoicesPage?: { page: number; pageSize: number; totalCount: number };
  collectionInvoices?: CollectionInvoiceOption[];
  collectionInvoicesPage?: { page: number; pageSize: number; totalCount: number };
  collection?: CollectionValue;
  requestDate: Date;
}) {
  const router = useRouter();
  const [providerId, setProviderId] = useState(String(collection?.insuranceProviderId ?? ""));
  const [selectedIds, setSelectedIds] = useState<number[]>(collection?.invoiceIds ?? []);
  const [paymentMode, setPaymentMode] = useState(collection?.paymentMode ?? "");
  const [paymentReference, setPaymentReference] = useState(collection?.paymentReference ?? "");
  const [bank, setBank] = useState(collection?.bank ?? "");
  const [collected, setCollected] = useState(collection?.collected ?? false);
  const [collectionDate, setCollectionDate] = useState(collection?.collectionDate ? toDateInputValue(collection.collectionDate) : "");
  const [recordFilter, setRecordFilter] = useState("");
  const [pending, setPending] = useState(false);
  const [invoiceRows, setInvoiceRows] = useState(providerId ? availableInvoices : []);
  const [collectionRows, setCollectionRows] = useState(collectionInvoices);
  const [invoicePage, setInvoicePage] = useState(providerId
    ? availableInvoicesPage ?? { page: 1, pageSize: 25, totalCount: availableInvoices.length }
    : { page: 1, pageSize: 25, totalCount: 0 });
  const [collectionPage, setCollectionPage] = useState(collectionInvoicesPage ?? { page: 1, pageSize: 25, totalCount: collectionInvoices.length });
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [selectedInvoices, setSelectedInvoices] = useState<Record<number, InvoiceOption>>({});
  const requestId = useRef(0);
  const invoices = collection ? collectionRows : invoiceRows;
  const total = collection?.totalAmount ?? Object.values(selectedInvoices).reduce((sum, invoice) => sum + invoice.totalAmount, 0);

  const loadAvailableInvoices = useCallback(async (page: number) => {
    if (!providerId) {
      setInvoiceRows([]);
      setInvoicePage({ page: 1, pageSize: 25, totalCount: 0 });
      return;
    }
    const request = ++requestId.current;
    setLoadingInvoices(true);
    try {
      const result = await listAvailableCollectionInvoicesPage(Number(providerId), recordFilter, { page });
      if (request !== requestId.current) return;
      setInvoiceRows(result.rows);
      setInvoicePage({ page: result.page, pageSize: result.pageSize, totalCount: result.totalCount });
    } catch (error) {
      if (request === requestId.current) notifyError(error, "Les factures n'ont pas pu être chargées.");
    } finally {
      if (request === requestId.current) setLoadingInvoices(false);
    }
  }, [providerId, recordFilter]);

  const loadCollectionInvoices = async (page: number) => {
    if (!collection) return;
    setLoadingInvoices(true);
    try {
      const result = await listInvoiceCollectionInvoicesPage(collection.id, { page });
      setCollectionRows(result.rows);
      setCollectionPage({ page: result.page, pageSize: result.pageSize, totalCount: result.totalCount });
    } catch (error) {
      notifyError(error, "Les factures de l'encaissement n'ont pas pu être chargées.");
    } finally {
      setLoadingInvoices(false);
    }
  };

  useEffect(() => {
    if (collection) return;
    const timeout = window.setTimeout(() => void loadAvailableInvoices(1), 250);
    return () => window.clearTimeout(timeout);
  }, [collection, loadAvailableInvoices]);

  const toggleInvoice = (invoice: InvoiceOption | CollectionInvoiceOption, checked: boolean) => {
    setSelectedIds((ids) => checked ? [...ids, invoice.id] : ids.filter((value) => value !== invoice.id));
    setSelectedInvoices((current) => {
      if (checked) return { ...current, [invoice.id]: { ...invoice, insuranceProviderId: collection?.insuranceProviderId ?? Number(providerId) } };
      const next = { ...current };
      delete next[invoice.id];
      return next;
    });
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    try {
      const input = {
        insuranceProviderId: Number(providerId),
        invoiceIds: selectedIds,
        paymentMode: paymentMode ? paymentMode as "CHQ" | "VRM" | "CSH" : null,
        paymentReference: paymentReference || null,
        bank: bank || null,
        collected,
        collectionDate: collectionDate ? new Date(`${collectionDate}T00:00:00`) : null,
      };
      if (collection) {
        const updated = await updateInvoiceCollection(collection.id, input);
        if (!updated) throw new Error("Encaissement de facture introuvable.");
      } else {
        await createInvoiceCollection(input);
      }
      notify(collection ? "Encaissement mis à jour." : "Encaissement créé.");
      router.refresh();
    } catch (caught) {
      notifyError(caught, "L'encaissement n'a pas pu être enregistré.");
    } finally {
      setPending(false);
    }
  };

  const remove = async () => {
    if (!collection || collection.collected || !window.confirm("Supprimer cet encaissement ?")) return;
    setPending(true);
    try {
      const deleted = await deleteInvoiceCollection(collection.id);
      if (!deleted) throw new Error("Encaissement de facture introuvable.");
      notify("Encaissement supprimé.");
      router.push("/billing/collections");
      router.refresh();
    } catch (caught) {
      notifyError(caught, "L'encaissement n'a pas pu être supprimé.");
    } finally {
      setPending(false);
    }
  };

  return <form onSubmit={submit} className="space-y-5">
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      <label className="block"><FieldLabel>Compagnie d&apos;Assurance</FieldLabel><select required value={providerId} disabled={Boolean(collection)} onChange={(event) => { setProviderId(event.target.value); setSelectedIds([]); setSelectedInvoices({}); }} className={inputClass}><option value="">Sélectionner une Compagnie</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></label>
      <ReadOnlyField label="Date de Demande" value={formatDate(collection?.requestDate ?? requestDate)} />
      <ReadOnlyField label="Montant à Payer" value={total.toFixed(2)} />
      <label className="block"><FieldLabel>Mode de Paiement</FieldLabel><select value={paymentMode} onChange={(event) => setPaymentMode(event.target.value as typeof paymentMode)} className={inputClass}>{paymentModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select></label>
      <label className="block"><FieldLabel>Référence de Paiement</FieldLabel><input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} className={inputClass} /></label>
      <label className="block"><FieldLabel>Banque</FieldLabel><input value={bank} onChange={(event) => setBank(event.target.value)} className={inputClass} /></label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm font-medium text-slate-700"><input type="checkbox" checked={collected} disabled={Boolean(collection?.collected)} onChange={(event) => setCollected(event.target.checked)} className="h-4 w-4 accent-teal-700" />Encaissée</label>
      <label className="block"><FieldLabel>Date d&apos;Encaissement</FieldLabel><input type="date" value={collectionDate} disabled={!collected || Boolean(collection?.collected)} onChange={(event) => setCollectionDate(event.target.value)} className={inputClass} /></label>
      </div>
    </section>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-5">
        <h2 className="text-xl font-bold text-teal-800">Factures</h2>
        {!collection ? <label className="block w-full max-w-sm"><FieldLabel>Dossier Médical</FieldLabel><input value={recordFilter} onChange={(event) => setRecordFilter(event.target.value)} className={inputClass} /></label> : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-180 border-collapse text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500"><tr>
            {collection ? null : <th className="px-5 py-3 font-semibold">Sélectionner</th>}<th className="px-5 py-3 font-semibold">Référence</th><th className="px-5 py-3 font-semibold">Dossier</th><th className="px-5 py-3 font-semibold">Date d&apos;Émission</th><th className="px-5 py-3 text-right font-semibold">Montant à Facturer</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">{invoices.map((invoice) => <tr key={invoice.id} className="transition-colors hover:bg-teal-50/40">
            {collection ? null : <td className="px-5 py-4"><input type="checkbox" checked={selectedIds.includes(invoice.id)} onChange={(event) => toggleInvoice(invoice, event.target.checked)} className="h-4 w-4 accent-teal-700" /></td>}
            <td className="whitespace-nowrap px-5 py-4">{formatBillingReference("invoice", invoice.reference)}</td><td className="whitespace-nowrap px-5 py-4">{formatMedicalRecordReference(invoice.medicalRecordType, invoice.medicalRecordReference)}</td><td className="whitespace-nowrap px-5 py-4">{formatDate(invoice.issueDate)}</td><td className="whitespace-nowrap px-5 py-4 text-right">{invoice.totalAmount.toFixed(2)}</td>
          </tr>)}
          {!invoices.length ? <tr><td colSpan={collection ? 4 : 5} className="px-5 py-12 text-center text-sm text-slate-500">{loadingInvoices ? "Chargement des Factures..." : providerId ? "Aucune facture disponible pour cette compagnie." : "Sélectionnez une compagnie d’assurance pour afficher les factures."}</td></tr> : null}</tbody>
        </table>
      </div>
      <ClientServerPagination
        page={collection ? collectionPage.page : invoicePage.page}
        pageSize={collection ? collectionPage.pageSize : invoicePage.pageSize}
        totalCount={collection ? collectionPage.totalCount : invoicePage.totalCount}
        pending={loadingInvoices}
        onPageChange={(page) => collection ? void loadCollectionInvoices(page) : void loadAvailableInvoices(page)}
      />
    </section>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {collection && !collection.collected ? <button type="button" onClick={() => void remove()} disabled={pending} className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 className="h-4 w-4" />Supprimer l&apos;Encaissement</button> : <span />}
      <button type="submit" disabled={pending || !selectedIds.length} className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">{pending ? "Enregistrement..." : collection ? "Enregistrer les Modifications" : "Créer l'Encaissement"}</button>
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
