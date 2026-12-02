"use server";

import { z } from "zod";
import {
  createBillingInvoice,
  deleteBillingInvoice,
  listBillingInvoices,
  updateBillingInvoice,
} from "./billingInvoices";
import {
  invoiceCreateInputSchema,
  invoiceServiceInputSchema,
  nonNegativeAmountSchema,
  positiveIdSchema,
} from "./validation";

const invoiceGridInputSchema = z.object({
  medicalRecordId: positiveIdSchema.optional(),
  recordId: positiveIdSchema.optional(),
  services: z.array(invoiceServiceInputSchema).min(1),
}).passthrough();

const invoiceAmountGridInputSchema = z.object({
  totalAmount: nonNegativeAmountSchema,
}).passthrough();

export async function listInvoices() {
  return (await listBillingInvoices()).map((invoice) => ({
    id: invoice.id,
    reference: invoice.reference,
    date: invoice.issueDate,
    totalAmount: invoice.totalAmount,
    medicalRecordId: invoice.medicalRecordId,
    medicalRecordReference: invoice.medicalRecordReference,
    accidentType: invoice.accidentType,
    collectionId: invoice.collectionId,
    collected: invoice.collected,
  }));
}

export async function createInvoice(input: { medicalRecordId: number; services: { id: number; paymentAmount: number; billingAmount: number; taxRate: number }[] }) {
  const values = invoiceCreateInputSchema.parse(input);
  return createBillingInvoice(values.medicalRecordId, values.services);
}

export async function createInvoiceFromGrid(values: Record<string, unknown>) {
  const parsed = invoiceGridInputSchema.parse(values);
  const medicalRecordId = parsed.medicalRecordId ?? parsed.recordId;
  if (medicalRecordId === undefined) throw new Error("Medical record is required.");
  const { services } = parsed;
  return createBillingInvoice(medicalRecordId, services);
}

export async function updateInvoice(id: number, input: { totalAmount: number }) {
  const invoiceId = positiveIdSchema.parse(id);
  const values = z.object({ totalAmount: nonNegativeAmountSchema }).strict().parse(input);
  return updateBillingInvoice(invoiceId, values.totalAmount);
}

export async function updateInvoiceFromGrid(id: number, values: Record<string, unknown>) {
  const invoiceId = positiveIdSchema.parse(id);
  const parsed = invoiceAmountGridInputSchema.parse(values);
  return updateBillingInvoice(invoiceId, parsed.totalAmount);
}

export async function deleteInvoice(id: number) {
  return deleteBillingInvoice(positiveIdSchema.parse(id));
}
