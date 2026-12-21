import { listInsurancePoliciesPage } from "@/db/actions/insurancePolicies";
import { InsurancePoliciesTable } from "@/app/insurance/policies/insurance-policies-table";
import { PageHeader } from "@/app/_components/page-header";
import { ShieldHalf } from "lucide-react";
import { getGridListFilters, getGridListQuery } from "@/app/_library/grid-list-query";

export const dynamic = "force-dynamic";

export default async function InsurancePoliciesPage({ searchParams }: {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
	const [query, filters] = await Promise.all([
		getGridListQuery(searchParams, "statusDate"),
		getGridListFilters(searchParams, ["policyNumber", "clientCompany", "status"]),
	]);
	const list = await listInsurancePoliciesPage({ ...query, filters });
	return (
		<section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
			<div className="mx-auto max-w-375 space-y-8">
				<PageHeader section="Assurance" title="Polices des Clients" icon={<ShieldHalf className="h-6 w-6" />} />
				<InsurancePoliciesTable key={JSON.stringify([list.page, list.filters, list.sort, list.sortDesc])} {...list} />
			</div>
		</section>
	);
}
