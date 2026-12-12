"use client";

import type { listRecordMedicalCertificatesPage } from "@/db/actions/medicalCertificates";
import type { listRecordMedicalDocumentsPage } from "@/db/actions/medicalDocuments";
import type { listRecordServicesPage } from "@/db/actions/services";
import { MedicalCertificatesTable } from "./medical-certificates-table";
import { MedicalDocumentsTable } from "./medical-documents-table";
import { MedicalServicesTable } from "./medical-services-table";

type ServicePage = Awaited<ReturnType<typeof listRecordServicesPage>>;
type CertificatePage = Awaited<ReturnType<typeof listRecordMedicalCertificatesPage>>;
type DocumentPage = Awaited<ReturnType<typeof listRecordMedicalDocumentsPage>>;
type ServiceTypeOption = { id: number; label: string; targetProfile: string; paymentAmount: number; billingAmount: number; taxRate: number };
type ProviderOption = { id: number; label: string; profile: string };

export function MedicalRecordDetailsTables({ recordId, services, certificates, documents, serviceTypes, providers, readOnly }: {
  recordId: number;
  services: ServicePage;
  certificates: CertificatePage;
  documents: DocumentPage;
  serviceTypes: ServiceTypeOption[];
  providers: ProviderOption[];
  readOnly: boolean;
}) {
  return <div className="space-y-8">
    <MedicalServicesTable recordId={recordId} initialServices={services} serviceTypes={serviceTypes} providers={providers} readOnly={readOnly} />
    <MedicalCertificatesTable recordId={recordId} initialCertificates={certificates} readOnly={readOnly} />
    <MedicalDocumentsTable recordId={recordId} initialDocuments={documents} readOnly={readOnly} />
  </div>;
}
