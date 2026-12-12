"use server";

import { asc, count, desc, eq } from "drizzle-orm";

import { db } from "../index";
import { assertMedicalRecordOpen, touchMedicalRecord } from "./medicalRecordAudit";
import { medicalDocuments } from "../schemas";
import type { MedicalDocument } from "../schemas";
import { getNewMedicalDocumentPdfFile } from "../library/fileGeneration";
import { discardStoredFile, replaceStoredFile, saveNewStoredFile } from "../library/fileStorage";
import { ensureMedicalDocumentFilePath } from "../library/generated-file-paths";
import { normalizeMedicalDocumentType } from "../library/medicalDocumentTypes";
import { medicalDocumentInputSchema, positiveIdSchema } from "../library/validation";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema } from "../library/validation";

const DOCUMENT_SORT_KEYS = ["type", "generationDate", "filePath", "observation"] as const;
type DocumentSortKey = typeof DOCUMENT_SORT_KEYS[number];
type MedicalDocumentInput = Pick<MedicalDocument, "type" | "observation">;

export async function listRecordMedicalDocumentsPage(recordId: number, options: GridListOptions = {}) {
  recordId = positiveIdSchema.parse(recordId);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(medicalDocuments)
    .where(eq(medicalDocuments.medicalRecordId, recordId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isDocumentSortKey(options.sort) ? options.sort : "generationDate";
  const sortColumn = sort === "type" ? medicalDocuments.type
    : sort === "filePath" ? medicalDocuments.filePath
      : sort === "observation" ? medicalDocuments.observation : medicalDocuments.generationDate;
  const direction = options.sortDesc === true ? desc : asc;
  const rows = await db.select({
    id: medicalDocuments.id,
    type: medicalDocuments.type,
    generationDate: medicalDocuments.generationDate,
    observation: medicalDocuments.observation,
    filePath: medicalDocuments.filePath,
  }).from(medicalDocuments)
    .where(eq(medicalDocuments.medicalRecordId, recordId))
    .orderBy(direction(sortColumn), asc(medicalDocuments.id))
    .limit(pageSize).offset(offset);
  const rowsWithFilenames = await Promise.all(rows.map(async ({ filePath, ...row }) => {
    const storedPath = filePath ?? await ensureMedicalDocumentFilePath(row.id);
    if (!storedPath) throw new Error("The medical document file could not be found.");
    const fileName = storedPath.split("/").at(-1);
    if (!fileName) throw new Error("The medical document filename is invalid.");
    return { ...row, type: normalizeMedicalDocumentType(row.type), fileName };
  }));
  return { rows: rowsWithFilenames, totalCount, page, pageSize, sort, sortDesc: options.sortDesc === true };
}

function isDocumentSortKey(value: unknown): value is DocumentSortKey {
  return DOCUMENT_SORT_KEYS.some((key) => key === value);
}

export async function createMedicalDocument(recordId: number, input: MedicalDocumentInput) {
  recordId = positiveIdSchema.parse(recordId);
  const values = medicalDocumentInputSchema.parse(input);
  const generationDate = new Date();
  const fileOptions = await getNewMedicalDocumentPdfFile(recordId, {
    type: values.type,
    generationDate,
    observation: values.observation || null,
  });
  const stored = await saveNewStoredFile(fileOptions);

  try {
    return db.transaction((tx) => {
      assertMedicalRecordOpen(tx, recordId);
      const [document] = tx.insert(medicalDocuments).values({
        medicalRecordId: recordId,
        type: values.type,
        generationDate,
        observation: values.observation || null,
        filePath: stored,
      }).returning().all();
      if (!document) throw new Error("The medical document could not be created.");
      touchMedicalRecord(tx, recordId);
      return document;
    });
  } catch (error) {
    await discardStoredFile(stored);
    throw error;
  }
}

export async function updateMedicalDocument(id: number, input: MedicalDocumentInput) {
  id = positiveIdSchema.parse(id);
  const values = medicalDocumentInputSchema.parse(input);
  const [existing] = await db.select({
    medicalRecordId: medicalDocuments.medicalRecordId,
    filePath: medicalDocuments.filePath,
  }).from(medicalDocuments).where(eq(medicalDocuments.id, id));
  if (!existing) return null;

  const generationDate = new Date();
  const fileOptions = await getNewMedicalDocumentPdfFile(existing.medicalRecordId, {
    type: values.type,
    generationDate,
    observation: values.observation || null,
  });
  const stored = await replaceStoredFile({ ...fileOptions, previousPath: existing.filePath });

  try {
    const document = db.transaction((tx) => {
      const [current] = tx.select({
        medicalRecordId: medicalDocuments.medicalRecordId,
      }).from(medicalDocuments).where(eq(medicalDocuments.id, id)).all();
      if (!current) return null;
      assertMedicalRecordOpen(tx, current.medicalRecordId);
      const [updated] = tx.update(medicalDocuments).set({
        type: values.type,
        generationDate,
        observation: values.observation || null,
        filePath: stored.filePath,
      }).where(eq(medicalDocuments.id, id)).returning().all();
      if (updated) touchMedicalRecord(tx, current.medicalRecordId);
      return updated ?? null;
    });
    if (!document) await stored.rollback();
    return document;
  } catch (error) {
    await stored.rollback();
    throw error;
  }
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
