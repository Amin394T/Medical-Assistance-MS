import { listInsurancePolicies } from "@/db/actions/insurancePolicies";
import { listAccidentCauses, listJobs } from "@/db/actions/medicalRecords";
import { MedicalRecordCallForm } from "@/app/assistance/call/medical-record-call-form";
import { PageHeader } from "@/app/_components/page-header";
import { Headset } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function CallPage() {
	const [policies, jobs, accidentCauses] = await Promise.all([listInsurancePolicies(), listJobs(), listAccidentCauses()]);
	const now = new Date();

	return (
		<section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
			<div className="mx-auto max-w-6xl">
				<PageHeader section="Assistance" title="Déclaration d'Urgence" icon={<Headset className="h-6 w-6" />} />
				<MedicalRecordCallForm
			policies={policies.map(({ id, policyNumber, clientCompany, insuranceCompany }) => ({
				id,
				policyNumber,
				clientCompanyLabel: clientCompany,
				insuranceCompanyLabel: insuranceCompany,
			}))}
			jobs={jobs.filter((job): job is string => job !== null)}
			accidentCauses={accidentCauses.filter((cause): cause is string => cause !== null)}
			displayReportingDate={now.toISOString()}
				/>
			</div>
		</section>
	);
}
