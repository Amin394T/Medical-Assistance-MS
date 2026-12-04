"use server";

import { asc, count, desc, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";

import { db } from "../index";
import { touchMedicalRecord } from "./medicalRecordAudit";
import { billingInvoices, invoiceSettlements, medicalRecords, medicalServices, serviceProviders, serviceTypes } from "../schemas";
import type { MedicalService } from "../schemas";
import {
  medicalServiceInputSchema,
  medicalServiceUpdateSchema,
  positiveIdSchema,
} from "./validation";
import { getGridPage } from "./gridList";
import type { GridListOptions } from "./gridListTypes";
import { gridListOptionsSchema } from "./validation";

type MedicalServiceUpdate = Pick<MedicalService,
  "serviceTypeId" | "serviceProviderId" | "date" | "place" | "observation" | "paymentAmount" | "billingAmount" | "taxRate"
>;

export async function listRecordMedicalServices(recordId: number) {
  recordId = positiveIdSchema.parse(recordId);
  const rows = await db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    serviceProviderId: medicalServices.serviceProviderId,
    serviceTypeId: medicalServices.serviceTypeId,
    date: medicalServices.date,
    place: medicalServices.place,
    observation: medicalServices.observation,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
    invoiceId: medicalServices.invoiceId,
    invoiceReference: sql<number | null>`billing_invoices.reference`,
    settlementId: medicalServices.settlementId,
    settlementSettled: invoiceSettlements.settled,
    serviceProvider: serviceProviders.label,
    serviceType: serviceTypes.label,
  }).from(medicalServices)
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .leftJoin(billingInvoices, eq(medicalServices.invoiceId, billingInvoices.id))
    .leftJoin(invoiceSettlements, eq(medicalServices.settlementId, invoiceSettlements.id))
    .where(eq(medicalServices.medicalRecordId, recordId))
    .orderBy(asc(medicalServices.date));
  return rows;
}

const RECORD_SERVICE_SORT_KEYS = [
  "serviceType", "serviceProvider", "date", "place", "invoiceReference", "settlementSettled", "observation",
] as const;

export async function listRecordMedicalServicesPage(recordId: number, options: GridListOptions = {}) {
  recordId = positiveIdSchema.parse(recordId);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(medicalServices)
    .where(eq(medicalServices.medicalRecordId, recordId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isRecordServiceSortKey(options.sort) ? options.sort : "date";
  const sortColumn = sort === "serviceType" ? serviceTypes.label
    : sort === "serviceProvider" ? serviceProviders.label
      : sort === "place" ? medicalServices.place
        : sort === "invoiceReference" ? billingInvoices.reference
          : sort === "settlementSettled" ? invoiceSettlements.settled
            : sort === "observation" ? medicalServices.observation : medicalServices.date;
  const direction = options.sortDesc === true ? desc : asc;
  const rows = await db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    serviceProviderId: medicalServices.serviceProviderId,
    serviceTypeId: medicalServices.serviceTypeId,
    date: medicalServices.date,
    place: medicalServices.place,
    observation: medicalServices.observation,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
    invoiceId: medicalServices.invoiceId,
    invoiceReference: billingInvoices.reference,
    settlementId: medicalServices.settlementId,
    settlementSettled: invoiceSettlements.settled,
    serviceProvider: serviceProviders.label,
    serviceType: serviceTypes.label,
  }).from(medicalServices)
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .leftJoin(billingInvoices, eq(medicalServices.invoiceId, billingInvoices.id))
    .leftJoin(invoiceSettlements, eq(medicalServices.settlementId, invoiceSettlements.id))
    .where(eq(medicalServices.medicalRecordId, recordId))
    .orderBy(direction(sortColumn), asc(medicalServices.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize, sort, sortDesc: options.sortDesc === true };
}

function isRecordServiceSortKey(value: unknown): value is typeof RECORD_SERVICE_SORT_KEYS[number] {
  return RECORD_SERVICE_SORT_KEYS.some((key) => key === value);
}

export async function createRecordMedicalService(recordId: number, values: Record<string, unknown>) {
  recordId = positiveIdSchema.parse(recordId);
  const input = medicalServiceInputSchema.parse(values);
  const serviceTypeId = input.serviceTypeId;
  const serviceProviderId = input.serviceProviderId;
  const [type] = await db.select().from(serviceTypes).where(eq(serviceTypes.id, serviceTypeId));
  if (!type) throw new Error("Service type not found.");
  await validateProvider(serviceProviderId, type.targetProfile);
  const [record] = await db.select({ id: medicalRecords.id }).from(medicalRecords).where(eq(medicalRecords.id, recordId));
  if (!record) throw new Error("Medical record not found.");
  const [created] = await db.insert(medicalServices).values({
    medicalRecordId: recordId,
    serviceTypeId,
    serviceProviderId,
    date: input.date ?? new Date(),
    place: input.place || null,
    observation: input.observation || null,
    paymentAmount: input.paymentAmount ?? type.paymentAmount,
    billingAmount: input.billingAmount ?? type.billingAmount,
    taxRate: input.taxRate ?? type.taxRate,
  }).returning();
  if (created) await db.transaction((tx) => touchMedicalRecord(tx, recordId));
  return created;
}

export async function updateMedicalService(id: number, input: MedicalServiceUpdate) {
  id = positiveIdSchema.parse(id);
  const values = medicalServiceUpdateSchema.parse(input);
  const [existing] = await db.select().from(medicalServices).where(eq(medicalServices.id, id));
  if (!existing) return null;
  const [type] = await db.select().from(serviceTypes).where(eq(serviceTypes.id, values.serviceTypeId));
  if (!type) throw new Error("Service type not found.");
  await validateProvider(values.serviceProviderId, type.targetProfile);
  const [updated] = await db.update(medicalServices).set({
    serviceTypeId: values.serviceTypeId,
    serviceProviderId: values.serviceProviderId,
    date: values.date,
    place: values.place,
    observation: values.observation,
    paymentAmount: values.paymentAmount,
    billingAmount: values.billingAmount,
    taxRate: values.taxRate,
  }).where(eq(medicalServices.id, id)).returning();
  if (updated) await db.transaction((tx) => touchMedicalRecord(tx, existing.medicalRecordId));
  return updated ?? null;
}

export async function deleteMedicalService(id: number) {
  id = positiveIdSchema.parse(id);
  const [existing] = await db.select().from(medicalServices).where(eq(medicalServices.id, id));
  if (!existing) return null;
  if (existing.invoiceId !== null) throw new Error("Remove the service from its invoice before deleting it.");
  if (existing.settlementId !== null) throw new Error("Remove the service from its settlement before deleting it.");
  const [deleted] = await db.delete(medicalServices).where(eq(medicalServices.id, id)).returning();
  if (deleted) await db.transaction((tx) => touchMedicalRecord(tx, existing.medicalRecordId));
  return deleted ?? null;
}

async function validateProvider(id: number, profile: string) {
  const [provider] = await db.select({ profile: serviceProviders.profile }).from(serviceProviders)
    .where(eq(serviceProviders.id, id));
  if (!provider) throw new Error("Service provider not found.");
  if (provider.profile !== profile) throw new Error("Service provider and service type profiles do not match.");
}
