import { listInsuranceProvidersPage } from "@/db/actions/insuranceProviders";
import { InsuranceProvidersTable } from "@/app/insurance/providers/insurance-providers-table";
import { PageHeader } from "@/app/_components/page-header";
import { Building2 } from "lucide-react";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";

export const dynamic = "force-dynamic";

export default async function InsuranceProvidersPage({ searchParams }: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const [query, filters] = await Promise.all([
		getGridListQuery(searchParams, "label", false),
		getGridListFilters(searchParams, ["label"]),
	]);
	const list = await listInsuranceProvidersPage({ ...query, filters });

	return (
		<section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
			<div className="mx-auto max-w-375">
				<PageHeader section="Assurance" title="Compagnies d'Assurance" icon={<Building2 className="h-6 w-6" />} />
				<InsuranceProvidersTable key={JSON.stringify([list.page, list.filters, list.sort, list.sortDesc])} {...list} />
			</div>
		</section>
	);
}
