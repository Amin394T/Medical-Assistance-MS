"use server";

import { asc, count, desc, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";

import { db } from "../index";
import { assertMedicalRecordOpen, touchMedicalRecord } from "./medicalRecordAudit";
import { invoices, invoiceSettlements, services, serviceProviders, serviceTypes } from "../schemas";
import type { Service } from "../schemas";
import {
  serviceInputSchema,
  serviceUpdateSchema,
  positiveIdSchema,
} from "../library/validation";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema } from "../library/validation";

type ServiceUpdate = Pick<Service,
  "serviceTypeId" | "serviceProviderId" | "date" | "place" | "observation" | "paymentAmount" | "billingAmount" | "taxRate"
>;

export async function listRecordServices(recordId: number) {
  recordId = positiveIdSchema.parse(recordId);
  const rows = await db.select({
    id: services.id,
    medicalRecordId: services.medicalRecordId,
    serviceProviderId: services.serviceProviderId,
    serviceTypeId: services.serviceTypeId,
    date: services.date,
    place: services.place,
    observation: services.observation,
    paymentAmount: services.paymentAmount,
    billingAmount: services.billingAmount,
    taxRate: services.taxRate,
    invoiceId: services.invoiceId,
    invoiceReference: sql<number | null>`invoices.reference`,
    settlementId: services.settlementId,
    settlementSettled: invoiceSettlements.settled,
    serviceProvider: serviceProviders.label,
    serviceType: serviceTypes.label,
  }).from(services)
    .innerJoin(serviceProviders, eq(services.serviceProviderId, serviceProviders.id))
    .innerJoin(serviceTypes, eq(services.serviceTypeId, serviceTypes.id))
    .leftJoin(invoices, eq(services.invoiceId, invoices.id))
    .leftJoin(invoiceSettlements, eq(services.settlementId, invoiceSettlements.id))
    .where(eq(services.medicalRecordId, recordId))
    .orderBy(asc(services.date));
  return rows;
}

const RECORD_SERVICE_SORT_KEYS = [
  "serviceType", "serviceProvider", "date", "place", "invoiceReference", "settlementSettled", "observation",
] as const;

export async function listRecordServicesPage(recordId: number, options: GridListOptions = {}) {
  recordId = positiveIdSchema.parse(recordId);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(services)
    .where(eq(services.medicalRecordId, recordId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isRecordServiceSortKey(options.sort) ? options.sort : "date";
  const sortColumn = sort === "serviceType" ? serviceTypes.label
    : sort === "serviceProvider" ? serviceProviders.label
      : sort === "place" ? services.place
        : sort === "invoiceReference" ? invoices.reference
          : sort === "settlementSettled" ? invoiceSettlements.settled
            : sort === "observation" ? services.observation : services.date;
  const direction = options.sortDesc === true ? desc : asc;
  const rows = await db.select({
    id: services.id,
    medicalRecordId: services.medicalRecordId,
    serviceProviderId: services.serviceProviderId,
    serviceTypeId: services.serviceTypeId,
    date: services.date,
    place: services.place,
    observation: services.observation,
    paymentAmount: services.paymentAmount,
    billingAmount: services.billingAmount,
    taxRate: services.taxRate,
    invoiceId: services.invoiceId,
    invoiceReference: invoices.reference,
    settlementId: services.settlementId,
    settlementSettled: invoiceSettlements.settled,
    serviceProvider: serviceProviders.label,
    serviceType: serviceTypes.label,
  }).from(services)
    .innerJoin(serviceProviders, eq(services.serviceProviderId, serviceProviders.id))
    .innerJoin(serviceTypes, eq(services.serviceTypeId, serviceTypes.id))
    .leftJoin(invoices, eq(services.invoiceId, invoices.id))
    .leftJoin(invoiceSettlements, eq(services.settlementId, invoiceSettlements.id))
    .where(eq(services.medicalRecordId, recordId))
    .orderBy(direction(sortColumn), asc(services.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize, sort, sortDesc: options.sortDesc === true };
}

function isRecordServiceSortKey(value: unknown): value is typeof RECORD_SERVICE_SORT_KEYS[number] {
  return RECORD_SERVICE_SORT_KEYS.some((key) => key === value);
}

export async function createRecordService(recordId: number, values: Record<string, unknown>) {
  recordId = positiveIdSchema.parse(recordId);
  const input = serviceInputSchema.parse(values);
  const serviceTypeId = input.serviceTypeId;
  const serviceProviderId = input.serviceProviderId;
  const [type] = await db.select().from(serviceTypes).where(eq(serviceTypes.id, serviceTypeId));
  if (!type) throw new Error("Service type not found.");
  await validateProvider(serviceProviderId, type.targetProfile);
  return db.transaction((tx) => {
    assertMedicalRecordOpen(tx, recordId);
    const [created] = tx.insert(services).values({
      medicalRecordId: recordId,
      serviceTypeId,
      serviceProviderId,
      date: input.date ?? new Date(),
      place: input.place || null,
      observation: input.observation || null,
      paymentAmount: input.paymentAmount ?? type.paymentAmount,
      billingAmount: input.billingAmount ?? type.billingAmount,
      taxRate: input.taxRate ?? type.taxRate,
    }).returning().all();
    if (!created) throw new Error("The service could not be created.");
    touchMedicalRecord(tx, recordId);
    return created;
  });
}

export async function updateService(id: number, input: ServiceUpdate) {
  id = positiveIdSchema.parse(id);
  const values = serviceUpdateSchema.parse(input);
  const [existing] = await db.select().from(services).where(eq(services.id, id));
  if (!existing) return null;
  const [type] = await db.select().from(serviceTypes).where(eq(serviceTypes.id, values.serviceTypeId));
  if (!type) throw new Error("Service type not found.");
  await validateProvider(values.serviceProviderId, type.targetProfile);
  return db.transaction((tx) => {
    const [existing] = tx.select().from(services).where(eq(services.id, id)).all();
    if (!existing) return null;
    assertMedicalRecordOpen(tx, existing.medicalRecordId);
    const [updated] = tx.update(services).set({
      serviceTypeId: values.serviceTypeId,
      serviceProviderId: values.serviceProviderId,
      date: values.date,
      place: values.place,
      observation: values.observation,
      paymentAmount: values.paymentAmount,
      billingAmount: values.billingAmount,
      taxRate: values.taxRate,
    }).where(eq(services.id, id)).returning().all();
    if (updated) touchMedicalRecord(tx, existing.medicalRecordId);
    return updated ?? null;
  });
}

export async function deleteService(id: number) {
  id = positiveIdSchema.parse(id);
  return db.transaction((tx) => {
    const [existing] = tx.select().from(services).where(eq(services.id, id)).all();
    if (!existing) return null;
    assertMedicalRecordOpen(tx, existing.medicalRecordId);
    if (existing.invoiceId !== null) throw new Error("Remove the service from its invoice before deleting it.");
    if (existing.settlementId !== null) throw new Error("Remove the service from its settlement before deleting it.");
    const [deleted] = tx.delete(services).where(eq(services.id, id)).returning().all();
    if (deleted) touchMedicalRecord(tx, existing.medicalRecordId);
    return deleted ?? null;
  });
}

async function validateProvider(id: number, profile: string) {
  const [provider] = await db.select({ profile: serviceProviders.profile }).from(serviceProviders)
    .where(eq(serviceProviders.id, id));
  if (!provider) throw new Error("Service provider not found.");
  if (provider.profile !== profile) throw new Error("Service provider and service type profiles do not match.");
}
