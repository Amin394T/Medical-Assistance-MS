import { ClipboardPen } from "lucide-react";

import { getMedicalRecord, listAccidentCauses, listJobs } from "@/db/actions/medicalRecords";
import { listRecordMedicalCertificatesPage } from "@/db/actions/medicalCertificates";
import { listRecordServicesPage } from "@/db/actions/services";
import { listServiceProviders } from "@/db/actions/serviceProviders";
import { listServiceTypes } from "@/db/actions/serviceTypes";
import { MedicalRecordEditForm } from "./medical-record-edit-form";
import { MedicalRecordDetailsTables } from "./medical-record-details-tables";
import { PageHeader } from "@/app/_components/page-header";
import { formatMedicalRecordReference } from "@/app/_library/medical-record-reference";

export const dynamic = "force-dynamic";

export default async function MedicalRecordDetailsPage({ params }: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const recordId = Number(id);
	if (!Number.isInteger(recordId) || recordId < 1) return <Message message="Record not found." />;

	const [record, services, certificates, providers, serviceTypes, jobs, accidentCauses] = await Promise.all([
		getMedicalRecord(recordId),
		listRecordServicesPage(recordId),
		listRecordMedicalCertificatesPage(recordId),
		listServiceProviders(),
		listServiceTypes(),
		listJobs(),
		listAccidentCauses(),
	]);
	if (!record) return <Message message="Record Not Found." />;

	const reference = formatMedicalRecordReference(record.accidentType, record.reference);
	return (
		<section className="min-h-screen bg-[#f7f8fa] px-6 py-8 lg:px-10">
			<div className="mx-auto max-w-6xl">
				<PageHeader section="Medical record" title={reference} icon={<ClipboardPen />} />

				<MedicalRecordEditForm
					record={record}
					jobs={jobs.filter((job): job is string => job !== null)}
					accidentCauses={accidentCauses.filter((cause): cause is string => cause !== null)}
					regulatoryDoctors={providers.filter((provider) => provider.profile.trim().toLowerCase() === "regulatory doctor").map((provider) => provider.label)}
				/>
				<MedicalRecordDetailsTables recordId={recordId} services={services} certificates={certificates} serviceTypes={serviceTypes} providers={providers} />
			</div>
		</section>
	);
}

function Message({ message }: { message: string }) {
	return <section className="px-8 py-12 text-sm text-slate-600">{message}</section>;
}
