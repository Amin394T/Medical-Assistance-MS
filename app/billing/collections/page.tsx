import { Wallet } from "lucide-react";

import { PageHeader } from "@/app/_components/page-header";
import { InvoiceCollectionsTable } from "@/app/billing/collections/invoice-collections-table";
import { listInvoiceCollectionsPage } from "@/db/actions/invoiceCollections";
import { listInsuranceProviders } from "@/db/actions/insuranceProviders";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";

export const dynamic = "force-dynamic";

export default async function InvoiceCollectionsPage({ searchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [query, filters, providers] = await Promise.all([
    getGridListQuery(searchParams, "requestDate"),
    getGridListFilters(searchParams, ["reference", "insuranceProvider", "requestFrom", "requestTo", "collected"]),
    listInsuranceProviders(),
  ]);
  const collections = await listInvoiceCollectionsPage({ ...query, filters });
  return <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10"><div className="mx-auto max-w-375">
    <PageHeader section="Facturation" title="Encaissement des Factures" icon={<Wallet className="h-6 w-6" />} />
    <InvoiceCollectionsTable key={JSON.stringify([collections.page, collections.filters, collections.sort, collections.sortDesc])} {...collections} providers={providers.map(({ label }) => label)} />
  </div></section>;
}
