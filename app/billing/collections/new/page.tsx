import { Wallet } from "lucide-react";

import { InvoiceCollectionForm } from "@/app/billing/collections/invoice-collection-form";
import { PageHeader } from "@/app/_components/page-header";
import { listAvailableCollectionInvoicesPage } from "@/db/actions/invoiceCollections";
import { listInsuranceProviders } from "@/db/actions/insuranceProviders";

export const dynamic = "force-dynamic";

export default async function NewInvoiceCollectionPage() {
  const requestDate = new Date();
  const [providers, invoices] = await Promise.all([
    listInsuranceProviders(),
    listAvailableCollectionInvoicesPage(undefined, "", { page: 1 }),
  ]);
  return <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10"><div className="mx-auto max-w-6xl">
    <PageHeader section="Facturation" title="Détails de l'Encaissement" icon={<Wallet className="h-6 w-6" />} />
    <InvoiceCollectionForm providers={providers.map(({ id, label }) => ({ id, label }))} availableInvoices={invoices.rows} availableInvoicesPage={invoices} requestDate={requestDate} />
  </div></section>;
}
