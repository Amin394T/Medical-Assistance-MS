"use server";

import { asc, count, desc, eq } from "drizzle-orm";

import { db } from "../index";
import { assertMedicalRecordOpen, touchMedicalRecord } from "./medicalRecordAudit";
import { medicalCertificates, medicalRecords } from "../schemas";
import { saveCertificateImageFile } from "../library/fileStorage";
import { medicalCertificateInputSchema, positiveIdSchema } from "../library/validation";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema } from "../library/validation";

export async function listRecordMedicalCertificates(recordId: number) {
  recordId = positiveIdSchema.parse(recordId);
  return db.select().from(medicalCertificates)
    .where(eq(medicalCertificates.medicalRecordId, recordId))
    .orderBy(asc(medicalCertificates.startDate));
}

const RECORD_CERTIFICATE_SORT_KEYS = [
  "type", "startDate", "dayCount", "endDate", "compensationRate", "observation", "filePath",
] as const;

export async function listRecordMedicalCertificatesPage(recordId: number, options: GridListOptions = {}) {
  recordId = positiveIdSchema.parse(recordId);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(medicalCertificates)
    .where(eq(medicalCertificates.medicalRecordId, recordId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isRecordCertificateSortKey(options.sort) ? options.sort : "startDate";
  const sortColumn = sort === "filePath" ? medicalCertificates.filePath
    : sort === "compensationRate" ? medicalCertificates.compensationRate
      : sort === "dayCount" ? medicalCertificates.dayCount
        : sort === "startDate" ? medicalCertificates.startDate
          : sort === "endDate" ? medicalCertificates.endDate
            : sort === "observation" ? medicalCertificates.observation : medicalCertificates.type;
  const direction = options.sortDesc === true ? desc : asc;
  const rows = await db.select().from(medicalCertificates)
    .where(eq(medicalCertificates.medicalRecordId, recordId))
    .orderBy(direction(sortColumn), asc(medicalCertificates.id))
    .limit(pageSize).offset(offset);
  return {
    rows,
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

export async function createMedicalCertificate(recordId: number, formData: FormData) {
  recordId = positiveIdSchema.parse(recordId);
  const values = medicalCertificateInputSchema.parse(parseCertificateValues(formData));
  const upload = getCertificateUpload(formData);
  const [record] = await db.select({
    reference: medicalRecords.reference,
    accidentDate: medicalRecords.accidentDate,
  }).from(medicalRecords).where(eq(medicalRecords.id, recordId));
  if (!record) throw new Error("Medical record not found.");
  const stored = upload ? await saveCertificateImageFile({
    year: record.accidentDate.getFullYear(),
    recordReference: record.reference,
    certificateType: values.type,
    upload,
  }) : null;

  try {
    return db.transaction((tx) => {
      assertMedicalRecordOpen(tx, recordId);
      const [certificate] = tx.insert(medicalCertificates).values({
        medicalRecordId: recordId,
        type: values.type,
        compensationRate: values.compensationRate,
        dayCount: values.dayCount,
        startDate: values.startDate,
        endDate: values.endDate,
        observation: values.observation,
        filePath: stored?.filePath ?? null,
      }).returning().all();
      if (!certificate) throw new Error("The medical certificate could not be created.");
      touchMedicalRecord(tx, recordId);
      return certificate;
    });
  } catch (error) {
    await stored?.rollback();
    throw error;
  }
}

export async function updateMedicalCertificate(id: number, formData: FormData) {
  id = positiveIdSchema.parse(id);
  const values = medicalCertificateInputSchema.parse(parseCertificateValues(formData));
  const upload = getCertificateUpload(formData);
  const [existing] = await db.select({
    medicalRecordId: medicalCertificates.medicalRecordId,
    filePath: medicalCertificates.filePath,
    reference: medicalRecords.reference,
    accidentDate: medicalRecords.accidentDate,
  }).from(medicalCertificates)
    .innerJoin(medicalRecords, eq(medicalCertificates.medicalRecordId, medicalRecords.id))
    .where(eq(medicalCertificates.id, id));
  if (!existing) return null;

  const stored = upload ? await saveCertificateImageFile({
    year: existing.accidentDate.getFullYear(),
    recordReference: existing.reference,
    certificateType: values.type,
    upload,
    previousPath: existing.filePath,
  }) : null;
  try {
    const certificate = db.transaction((tx) => {
      const [current] = tx.select({
        medicalRecordId: medicalCertificates.medicalRecordId,
      }).from(medicalCertificates).where(eq(medicalCertificates.id, id)).all();
      if (!current) return null;
      assertMedicalRecordOpen(tx, current.medicalRecordId);
      const [updated] = tx.update(medicalCertificates).set({
        type: values.type,
        compensationRate: values.compensationRate,
        dayCount: values.dayCount,
        startDate: values.startDate,
        endDate: values.endDate,
        observation: values.observation,
        filePath: stored?.filePath ?? existing.filePath,
      }).where(eq(medicalCertificates.id, id)).returning().all();
      if (updated) touchMedicalRecord(tx, current.medicalRecordId);
      return updated ?? null;
    });
    if (!certificate) await stored?.rollback();
    return certificate;
  } catch (error) {
    await stored?.rollback();
    throw error;
  }
}

export async function deleteMedicalCertificate(id: number) {
  id = positiveIdSchema.parse(id);
  return db.transaction((tx) => {
    const [existing] = tx.select({
      medicalRecordId: medicalCertificates.medicalRecordId,
    }).from(medicalCertificates).where(eq(medicalCertificates.id, id)).all();
    if (!existing) return null;
    assertMedicalRecordOpen(tx, existing.medicalRecordId);
    const [record] = tx.delete(medicalCertificates)
      .where(eq(medicalCertificates.id, id)).returning().all();
    if (record) touchMedicalRecord(tx, existing.medicalRecordId);
    return record ?? null;
  });
}

function parseCertificateValues(formData: FormData) {
  const values = formData.get("values");
  if (typeof values !== "string") throw new Error("Certificate form values are missing.");
  return JSON.parse(values) as unknown;
}

function getCertificateUpload(formData: FormData) {
  const upload = formData.get("file");
  if (upload === null || (upload instanceof File && upload.size === 0)) return null;
  if (!(upload instanceof File)) throw new Error("Certificate file upload is invalid.");
  return upload;
}
