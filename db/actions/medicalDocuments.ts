"use server";

import { asc, count, desc, eq } from "drizzle-orm";

import { db } from "../index";
import { assertMedicalRecordOpen, touchMedicalRecord } from "./medicalRecordAudit";
import { medicalDocuments } from "../schemas";
import type { MedicalDocument } from "../schemas";
import { medicalDocumentInputSchema, positiveIdSchema } from "../library/validation";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema } from "../library/validation";

const DOCUMENT_SORT_KEYS = ["type", "generationDate", "uploaded", "observation"] as const;
type DocumentSortKey = typeof DOCUMENT_SORT_KEYS[number];
type MedicalDocumentInput = Pick<MedicalDocument, "type" | "uploaded" | "observation">;

export async function listRecordMedicalDocumentsPage(recordId: number, options: GridListOptions = {}) {
  recordId = positiveIdSchema.parse(recordId);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(medicalDocuments)
    .where(eq(medicalDocuments.medicalRecordId, recordId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isDocumentSortKey(options.sort) ? options.sort : "generationDate";
  const sortColumn = sort === "type" ? medicalDocuments.type
    : sort === "uploaded" ? medicalDocuments.uploaded
      : sort === "observation" ? medicalDocuments.observation : medicalDocuments.generationDate;
  const direction = options.sortDesc === true ? desc : asc;
  const rows = await db.select().from(medicalDocuments)
    .where(eq(medicalDocuments.medicalRecordId, recordId))
    .orderBy(direction(sortColumn), asc(medicalDocuments.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize, sort, sortDesc: options.sortDesc === true };
}

function isDocumentSortKey(value: unknown): value is DocumentSortKey {
  return DOCUMENT_SORT_KEYS.some((key) => key === value);
}

export async function createMedicalDocument(recordId: number, input: MedicalDocumentInput) {
  recordId = positiveIdSchema.parse(recordId);
  const values = medicalDocumentInputSchema.parse(input);
  return db.transaction((tx) => {
    assertMedicalRecordOpen(tx, recordId);
    const [document] = tx.insert(medicalDocuments).values({
      medicalRecordId: recordId,
      type: values.type,
      uploaded: values.uploaded || null,
      observation: values.observation || null,
    }).returning().all();
    if (!document) throw new Error("The medical document could not be created.");
    touchMedicalRecord(tx, recordId);
    return document;
  });
}

export async function updateMedicalDocument(id: number, input: MedicalDocumentInput) {
  id = positiveIdSchema.parse(id);
  const values = medicalDocumentInputSchema.parse(input);
  return db.transaction((tx) => {
    const [existing] = tx.select({
      medicalRecordId: medicalDocuments.medicalRecordId,
    }).from(medicalDocuments).where(eq(medicalDocuments.id, id)).all();
    if (!existing) return null;
    assertMedicalRecordOpen(tx, existing.medicalRecordId);
    const [document] = tx.update(medicalDocuments).set({
      type: values.type,
      uploaded: values.uploaded || null,
      observation: values.observation || null,
    }).where(eq(medicalDocuments.id, id)).returning().all();
    if (document) touchMedicalRecord(tx, existing.medicalRecordId);
    return document ?? null;
  });
}

export async function deleteMedicalDocument(id: number) {
  id = positiveIdSchema.parse(id);
  return db.transaction((tx) => {
    const [existing] = tx.select({
      medicalRecordId: medicalDocuments.medicalRecordId,
    }).from(medicalDocuments).where(eq(medicalDocuments.id, id)).all();
    if (!existing) return null;
    assertMedicalRecordOpen(tx, existing.medicalRecordId);
    const [document] = tx.delete(medicalDocuments).where(eq(medicalDocuments.id, id)).returning().all();
    if (document) touchMedicalRecord(tx, existing.medicalRecordId);
    return document ?? null;
  });
}
