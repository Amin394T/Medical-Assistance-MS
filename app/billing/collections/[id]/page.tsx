import { notFound } from "next/navigation";
import { Wallet } from "lucide-react";

import { InvoiceCollectionForm } from "@/app/billing/collections/invoice-collection-form";
import { PageHeader } from "@/app/_components/page-header";
import { formatBillingReference } from "@/app/_library/billing-reference";
import { getInvoiceCollection, listInvoiceCollectionInvoicesPage } from "@/db/actions/invoiceCollections";
import { listInsuranceProviders } from "@/db/actions/insuranceProviders";

export const dynamic = "force-dynamic";

export default async function InvoiceCollectionDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const [collection, invoices, providers] = await Promise.all([
    getInvoiceCollection(id),
    listInvoiceCollectionInvoicesPage(id),
    listInsuranceProviders(),
  ]);
  if (!collection) notFound();
  return <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10"><div className="mx-auto max-w-6xl">
    <PageHeader section="Facturation" title={formatBillingReference("collection", collection.reference)} icon={<Wallet className="h-6 w-6" />} />
    <InvoiceCollectionForm
      providers={providers.map(({ id: providerId, label }) => ({ id: providerId, label }))}
      collectionInvoices={invoices.rows}
      collectionInvoicesPage={invoices}
      collection={collection}
      requestDate={collection.requestDate}
    />
  </div></section>;
}
