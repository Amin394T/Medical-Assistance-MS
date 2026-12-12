import "server-only";

import { eq } from "drizzle-orm";

import { db } from "../index";
import {
  invoices,
  insurancePolicies,
  insuranceProviders,
  medicalDocuments,
  medicalRecords,
  services,
  serviceProviders,
  serviceTypes,
} from "../schemas";
import { renderInvoicePdf, renderMedicalDocumentPdf } from "./file-pdf-templates";
import { normalizeMedicalDocumentType } from "./medicalDocumentTypes";
import type { MedicalDocumentType } from "./medicalDocumentTypes";

export async function getRecordFileContext(recordId: number) {
  const [record] = await db.select({
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    accidentDate: medicalRecords.accidentDate,
    clientCompany: insurancePolicies.clientCompany,
    policyNumber: insurancePolicies.policyNumber,
    insuranceCompany: insuranceProviders.label,
    victimFirstName: medicalRecords.victimFirstName,
    victimLastName: medicalRecords.victimLastName,
  }).from(medicalRecords)
    .leftJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .leftJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .where(eq(medicalRecords.id, recordId));
  if (!record) throw new Error("Medical record not found for file generation.");
  return {
    ...record,
    clientCompany: record.clientCompany ?? "—",
    policyNumber: record.policyNumber ?? "—",
    insuranceCompany: record.insuranceCompany ?? "—",
    victimName: [record.victimFirstName, record.victimLastName].filter(Boolean).join(" "),
  };
}

export async function getInvoicePdfFile(invoiceId: number) {
  const [invoice] = await db.select({
    invoiceReference: invoices.reference,
    issueDate: invoices.issueDate,
    totalAmount: invoices.totalAmount,
    medicalRecordId: medicalRecords.id,
  }).from(invoices)
    .innerJoin(medicalRecords, eq(invoices.medicalRecordId, medicalRecords.id))
    .where(eq(invoices.id, invoiceId));
  if (!invoice) throw new Error("Invoice not found for file generation.");

  const record = await getRecordFileContext(invoice.medicalRecordId);
  const invoiceServices = await db.select({
    type: serviceTypes.label,
    provider: serviceProviders.label,
    date: services.date,
    billingAmount: services.billingAmount,
    taxRate: services.taxRate,
  }).from(services)
    .innerJoin(serviceTypes, eq(services.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(services.serviceProviderId, serviceProviders.id))
    .where(eq(services.invoiceId, invoiceId));
  const contents = await renderInvoicePdf({ ...record, ...invoice, services: invoiceServices });
  return {
    year: record.accidentDate.getFullYear(),
    folder: "FACT",
    filename: `FACT-${invoice.invoiceReference}.pdf`,
    contents,
  } as const;
}

export async function getMedicalDocumentPdfFile(documentId: number) {
  const [document] = await db.select({
    medicalRecordId: medicalDocuments.medicalRecordId,
    type: medicalDocuments.type,
    generationDate: medicalDocuments.generationDate,
    observation: medicalDocuments.observation,
  }).from(medicalDocuments).where(eq(medicalDocuments.id, documentId));
  if (!document) throw new Error("Medical document not found for file generation.");

  const record = await getRecordFileContext(document.medicalRecordId);
  const type = normalizeMedicalDocumentType(document.type);
  const contents = await renderMedicalDocumentPdf({ ...record, ...document, type });
  return {
    year: record.accidentDate.getFullYear(),
    folder: type,
    filename: `${type}-${record.medicalRecordReference}.pdf`,
    contents,
  } as const;
}

export async function getNewMedicalDocumentPdfFile(recordId: number, values: {
  type: MedicalDocumentType;
  generationDate: Date;
  observation: string | null;
}) {
  const record = await getRecordFileContext(recordId);
  const contents = await renderMedicalDocumentPdf({ ...record, ...values });
  return {
    year: record.accidentDate.getFullYear(),
    folder: values.type,
    filename: `${values.type}-${record.medicalRecordReference}.pdf`,
    contents,
  } as const;
}
