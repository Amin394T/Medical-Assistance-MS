import { ClipboardPen } from "lucide-react";

import { getMedicalRecord, listJobs } from "@/db/actions/medicalRecords";
import { listRecordMedicalCertificates } from "@/db/actions/medicalCertificates";
import { listRecordMedicalServices } from "@/db/actions/medicalServices";
import { listServiceProviders } from "@/db/actions/serviceProviders";
import { listServiceTypes } from "@/db/actions/serviceTypes";
import { MedicalRecordEditForm } from "@/app/_components/medical-record-edit-form";
import { MedicalRecordDetailsTables } from "@/app/_components/medical-record-details-tables";
import { PageHeader } from "@/app/_components/page-header";
import { formatMedicalRecordReference } from "@/app/_lib/medical-record-reference";

export const dynamic = "force-dynamic";

export default async function MedicalRecordDetailsPage({ params }: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const recordId = Number(id);
	if (!Number.isInteger(recordId) || recordId < 1) return <Message message="Record not found." />;

	const [record, services, certificates, providers, serviceTypes, jobs] = await Promise.all([
		getMedicalRecord(recordId),
		listRecordMedicalServices(recordId),
		listRecordMedicalCertificates(recordId),
		listServiceProviders(),
		listServiceTypes(),
		listJobs(),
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
				/>
				<MedicalRecordDetailsTables recordId={recordId} services={services} certificates={certificates} serviceTypes={serviceTypes} providers={providers} />
			</div>
		</section>
	);
}

function Message({ message }: { message: string }) {
	return <section className="px-8 py-12 text-sm text-slate-600">{message}</section>;
}
