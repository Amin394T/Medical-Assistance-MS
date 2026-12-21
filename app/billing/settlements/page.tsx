import { HandCoins } from "lucide-react";

import { PageHeader } from "@/app/_components/page-header";
import { InvoiceSettlementsTable } from "@/app/billing/settlements/invoice-settlements-table";
import { listInvoiceSettlementsPage } from "@/db/actions/invoiceSettlements";
import { listServiceProviders } from "@/db/actions/serviceProviders";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";

export const dynamic = "force-dynamic";

export default async function InvoiceSettlementsPage({ searchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [query, filters, providers] = await Promise.all([
    getGridListQuery(searchParams, "receptionDate"),
    getGridListFilters(searchParams, ["reference", "serviceProvider", "receptionFrom", "receptionTo", "settled"]),
    listServiceProviders(),
  ]);
  const settlements = await listInvoiceSettlementsPage({ ...query, filters });
  return <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10"><div className="mx-auto max-w-375">
    <PageHeader section="Facturation" title="Règlement des Prestataires" icon={<HandCoins className="h-6 w-6" />} />
    <InvoiceSettlementsTable key={JSON.stringify([settlements.page, settlements.filters, settlements.sort, settlements.sortDesc])} {...settlements} providers={providers.map(({ label }) => label)} />
  </div></section>;
}
