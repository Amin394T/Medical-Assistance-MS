import { Ambulance } from "lucide-react";

import { listServiceProvidersPage } from "@/db/actions/serviceProviders";
import { listProfiles } from "@/db/actions/serviceTypes";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";
import { ServiceProvidersTable } from "@/app/services/providers/service-providers-table";
import { PageHeader } from "@/app/_components/page-header";

export const dynamic = "force-dynamic";

export default async function ServiceProvidersPage({ searchParams }: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const [query, filters, profiles] = await Promise.all([
		getGridListQuery(searchParams, "label", false),
		getGridListFilters(searchParams, ["label", "profile"]),
		listProfiles(),
	]);
	const list = await listServiceProvidersPage({ ...query, filters });

	return (
		<section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
			<div className="mx-auto max-w-375">
				<PageHeader section="Prestations" title="Prestataires de Soins" icon={<Ambulance />} />
				<ServiceProvidersTable key={JSON.stringify([list.page, list.filters, list.sort, list.sortDesc])} {...list} profiles={profiles} />
			</div>
		</section>
	);
}