import { ReceiptText } from "lucide-react";

import { PageHeader } from "@/app/_components/page-header";
import { InvoicesTable } from "@/app/billing/invoices/billing-invoices-table";
import { listInvoicesPage } from "@/db/actions/invoices";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";

export const dynamic = "force-dynamic";

export default async function InvoicesPage({ searchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [query, filters] = await Promise.all([
    getGridListQuery(searchParams, "issueDate"),
    getGridListFilters(searchParams, ["reference", "record", "cashed"]),
  ]);
  const invoices = await listInvoicesPage({ ...query, filters });
  return (
    <section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
      <div className="mx-auto max-w-375">
        <PageHeader section="Facturation" title="Facturation des Dossiers" icon={<ReceiptText className="h-6 w-6" />} />
        <InvoicesTable key={JSON.stringify([invoices.page, invoices.filters, invoices.sort, invoices.sortDesc])} {...invoices} />
      </div>
    </section>
  );
}
