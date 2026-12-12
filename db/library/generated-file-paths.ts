import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "../index";
import { invoices, medicalDocuments } from "../schemas";
import { getInvoicePdfFile, getMedicalDocumentPdfFile } from "./fileGeneration";
import { discardStoredFile, saveNewStoredFile } from "./fileStorage";

export async function ensureInvoiceFilePath(invoiceId: number) {
  const [invoice] = await db.select({ filePath: invoices.filePath })
    .from(invoices).where(eq(invoices.id, invoiceId));
  if (!invoice) return null;
  if (invoice.filePath) return invoice.filePath;

  const filePath = await saveNewStoredFile(await getInvoicePdfFile(invoiceId));
  try {
    const [updated] = await db.update(invoices).set({ filePath })
      .where(and(eq(invoices.id, invoiceId), isNull(invoices.filePath)))
      .returning({ filePath: invoices.filePath });
    if (updated?.filePath) return updated.filePath;

    await discardStoredFile(filePath);
    const [latest] = await db.select({ filePath: invoices.filePath })
      .from(invoices).where(eq(invoices.id, invoiceId));
    if (latest?.filePath) return latest.filePath;
    throw new Error("The generated invoice file could not be linked to its invoice.");
  } catch (error) {
    await discardStoredFile(filePath);
    throw error;
  }
}

export async function ensureMedicalDocumentFilePath(documentId: number) {
  const [document] = await db.select({ filePath: medicalDocuments.filePath })
    .from(medicalDocuments).where(eq(medicalDocuments.id, documentId));
  if (!document) return null;
  if (document.filePath) return document.filePath;

  const filePath = await saveNewStoredFile(await getMedicalDocumentPdfFile(documentId));
  try {
    const [updated] = await db.update(medicalDocuments).set({ filePath })
      .where(and(eq(medicalDocuments.id, documentId), isNull(medicalDocuments.filePath)))
      .returning({ filePath: medicalDocuments.filePath });
    if (updated?.filePath) return updated.filePath;

    await discardStoredFile(filePath);
    const [latest] = await db.select({ filePath: medicalDocuments.filePath })
      .from(medicalDocuments).where(eq(medicalDocuments.id, documentId));
    if (latest?.filePath) return latest.filePath;
    throw new Error("The generated medical document file could not be linked to its record.");
  } catch (error) {
    await discardStoredFile(filePath);
    throw error;
  }
}
