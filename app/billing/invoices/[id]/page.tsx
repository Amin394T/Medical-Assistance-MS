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

  const collectionStatus = invoice.collected ? "Collected" : invoice.collectionId === null ? "Not Collected" : "Pending";

  return <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10"><div className="mx-auto max-w-375">
    <PageHeader section="Billing" title={formatBillingReference("invoice", invoice.reference)} icon={<ReceiptText className="h-6 w-6" />} />
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <DetailField label="Medical Record" value={formatMedicalRecordReference(invoice.accidentType, invoice.medicalRecordReference)} />
          <DetailField label="Issue Date" value={formatDate(invoice.issueDate)} />
          <DetailField label="Total Amount" value={invoice.totalAmount.toFixed(2)} />
          <DetailField label="Collection" value={collectionStatus} />
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="px-5 py-5"><h2 className="text-xl font-bold text-teal-800">Medical Services</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500"><tr>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Service Type</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Provider</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Date</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Payment Amount</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Billing Amount</th>
              <th className="whitespace-nowrap px-5 py-3 font-semibold">Tax Rate</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">{services.rows.length ? services.rows.map((service) => <tr key={service.id} className="transition-colors hover:bg-teal-50/40">
              <td className="whitespace-nowrap px-5 py-4">{service.serviceType}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.provider}</td>
              <td className="whitespace-nowrap px-5 py-4">{formatDate(service.date)}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.paymentAmount.toFixed(2)}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.billingAmount.toFixed(2)}</td>
              <td className="whitespace-nowrap px-5 py-4">{service.taxRate}</td>
            </tr>) : <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">No services are attached to this invoice.</td></tr>}</tbody>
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
