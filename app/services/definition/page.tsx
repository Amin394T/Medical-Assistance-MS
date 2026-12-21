import { Activity } from "lucide-react";
import { listProfiles, listServiceTypesPage } from "@/db/actions/serviceTypes";
import { ServiceTypesTable } from "@/app/services/definition/service-types-table";
import { PageHeader } from "@/app/_components/page-header";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";

export const dynamic = "force-dynamic";

export default async function ServiceTypesPage({ searchParams }: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const [query, filters, profiles] = await Promise.all([
		getGridListQuery(searchParams, "targetProfile", false),
		getGridListFilters(searchParams, ["label", "profile"]),
		listProfiles(),
	]);
	const list = await listServiceTypesPage({ ...query, filters });

	return (
		<section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
			<div className="mx-auto max-w-375">
				<PageHeader section="Prestations" title="Prestations Médicales" icon={<Activity className="h-6 w-6" />} />
				<ServiceTypesTable key={JSON.stringify([list.page, list.filters, list.sort, list.sortDesc])} {...list} profiles={profiles} />
			</div>
		</section>
	);
}
