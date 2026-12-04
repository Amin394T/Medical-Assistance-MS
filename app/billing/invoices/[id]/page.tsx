import { notFound } from "next/navigation";
import { ReceiptText } from "lucide-react";

import { PageHeader } from "@/app/_components/page-header";
import { formatDate } from "@/app/_lib/date-format";
import { formatBillingReference } from "@/app/_lib/billing-reference";
import { formatMedicalRecordReference } from "@/app/_lib/medical-record-reference";
import { getBillingInvoice, listBillingInvoiceServicesPage } from "@/db/actions/billingInvoices";
import { getGridListQuery } from "@/app/_lib/grid-list-query";
import { ServerGridPagination } from "@/app/_components/server-grid-pagination";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();

  const [invoice, query] = await Promise.all([
    getBillingInvoice(id),
    getGridListQuery(searchParams, "date", false),
  ]);
  if (!invoice) notFound();
  const services = await listBillingInvoiceServicesPage(id, query);

  const collectionStatus = invoice.collected ? "Encaissée" : invoice.collectionId === null ? "Non Encaissée" : "En Attente";

  return <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10"><div className="mx-auto max-w-375">
    <PageHeader section="Facturation" title={formatBillingReference("invoice", invoice.reference)} icon={<ReceiptText className="h-6 w-6" />} />
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <DetailField label="Dossier Médical" value={formatMedicalRecordReference(invoice.accidentType, invoice.medicalRecordReference)} />
          <DetailField label="Date d'Émission" value={formatDate(invoice.issueDate)} />
          <DetailField label="Montant Total" value={invoice.totalAmount.toFixed(2)} />
          <DetailField label="Encaissement" value={collectionStatus} />
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="px-5 py-5"><h2 className="text-xl font-bold text-teal-800">Services Médicaux</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500"><tr>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Type de Service</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Prestataire</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Date</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Montant à Payer</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Montant à Facturer</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Taux d&apos;Imposition</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">{services.rows.length ? services.rows.map((service) => <tr key={service.id} className="transition-colors hover:bg-teal-50/40">
              <td className="whitespace-nowrap px-5 py-4">{service.serviceType}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.provider}</td>
              <td className="whitespace-nowrap px-5 py-4">{formatDate(service.date)}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.paymentAmount.toFixed(2)}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.billingAmount.toFixed(2)}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.taxRate}</td>
            </tr>) : <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">Aucun Service n&apos;est Associé à cette Facture.</td></tr>}</tbody>
          </table>
        </div>
        <ServerGridPagination pathname={`/billing/invoices/${id}`} page={services.page} pageSize={services.pageSize} totalCount={services.totalCount} filters={{}} sort="date" sortDesc={false} />
      </section>
    </div>
  </div></section>;
}

function DetailField({ label, value }: { label: string; value: string }) {
  return <div>
    <span className="mb-2 block text-sm font-semibold text-slate-700">{label}</span>
    <div className="flex h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800">{value}</div>
  </div>;
}
