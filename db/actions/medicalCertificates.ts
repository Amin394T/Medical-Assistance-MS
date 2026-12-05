"use server";

import { asc, count, desc, eq } from "drizzle-orm";

import { db } from "../index";
import { touchMedicalRecord } from "./medicalRecordAudit";
import { medicalCertificates, serviceProviders } from "../schemas";
import type { MedicalCertificate, NewMedicalCertificate } from "../schemas";
import { medicalCertificateInputSchema, positiveIdSchema } from "../library/validation";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema } from "../library/validation";

export async function listRecordMedicalCertificates(recordId: number) {
  recordId = positiveIdSchema.parse(recordId);
  const rows = await db
    .select()
    .from(medicalCertificates)
    .leftJoin(serviceProviders, eq(medicalCertificates.serviceProviderId, serviceProviders.id))
    .where(eq(medicalCertificates.medicalRecordId, recordId));

  return rows.map(({ medical_certificates, service_providers }) => ({
    ...medical_certificates,
    serviceProvider: service_providers?.label ?? null,
  }));
}

const RECORD_CERTIFICATE_SORT_KEYS = [
  "type", "serviceProvider", "compensationRate", "dayCount", "startDate", "endDate", "observation",
] as const;

export async function listRecordMedicalCertificatesPage(recordId: number, options: GridListOptions = {}) {
  recordId = positiveIdSchema.parse(recordId);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(medicalCertificates)
    .where(eq(medicalCertificates.medicalRecordId, recordId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isRecordCertificateSortKey(options.sort) ? options.sort : "startDate";
  const sortColumn = sort === "serviceProvider" ? serviceProviders.label
    : sort === "compensationRate" ? medicalCertificates.compensationRate
      : sort === "dayCount" ? medicalCertificates.dayCount
        : sort === "startDate" ? medicalCertificates.startDate
          : sort === "endDate" ? medicalCertificates.endDate
            : sort === "observation" ? medicalCertificates.observation : medicalCertificates.type;
  const direction = options.sortDesc === true ? desc : asc;
  const rows = await db.select({
    certificate: medicalCertificates,
    serviceProvider: serviceProviders.label,
  }).from(medicalCertificates)
    .leftJoin(serviceProviders, eq(medicalCertificates.serviceProviderId, serviceProviders.id))
    .where(eq(medicalCertificates.medicalRecordId, recordId))
    .orderBy(direction(sortColumn), asc(medicalCertificates.id))
    .limit(pageSize).offset(offset);
  return {
    rows: rows.map(({ certificate, serviceProvider }) => ({
      ...certificate,
      serviceProvider: serviceProvider ?? null,
    })),
    totalCount,
    page,
    pageSize,
    sort,
    sortDesc: options.sortDesc === true,
  };
}

function isRecordCertificateSortKey(value: unknown): value is typeof RECORD_CERTIFICATE_SORT_KEYS[number] {
  return RECORD_CERTIFICATE_SORT_KEYS.some((key) => key === value);
}

export async function createMedicalCertificate(recordId: number, input: NewMedicalCertificate) {
  recordId = positiveIdSchema.parse(recordId);
  const values = medicalCertificateInputSchema.parse(input);
  return db.transaction((tx) => {
    const [record] = tx
      .insert(medicalCertificates)
      .values({
        medicalRecordId: recordId,
        type: values.type,
        serviceProviderId: values.serviceProviderId,
        compensationRate: values.compensationRate,
        dayCount: values.dayCount,
        startDate: values.startDate,
        endDate: values.endDate,
        observation: values.observation,
      })
      .returning()
      .all();
    if (!record) throw new Error("The medical certificate could not be created.");
    touchMedicalRecord(tx, recordId);
    return record;
  });
}

export async function updateMedicalCertificate(id: number, input: MedicalCertificate) {
  id = positiveIdSchema.parse(id);
  const values = medicalCertificateInputSchema.parse(input);
  return db.transaction((tx) => {
    const [existing] = tx
      .select({ medicalRecordId: medicalCertificates.medicalRecordId })
      .from(medicalCertificates)
      .where(eq(medicalCertificates.id, id))
      .all();
    if (!existing) return null;

    const [record] = tx
      .update(medicalCertificates)
      .set({
        type: values.type,
        serviceProviderId: values.serviceProviderId,
        compensationRate: values.compensationRate,
        dayCount: values.dayCount,
        startDate: values.startDate,
        endDate: values.endDate,
        observation: values.observation,
      })
      .where(eq(medicalCertificates.id, id))
      .returning()
      .all();
    if (record) touchMedicalRecord(tx, existing.medicalRecordId);
    return record ?? null;
  });
}

export async function deleteMedicalCertificate(id: number) {
  id = positiveIdSchema.parse(id);
  const [record] = await db
    .delete(medicalCertificates)
    .where(eq(medicalCertificates.id, id))
    .returning();
  return record ?? null;
}
