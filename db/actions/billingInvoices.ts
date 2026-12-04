"use server";

import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";

import { db } from "../index";
import {
  billingInvoices,
  insurancePolicies,
  insuranceProviders,
  invoiceCollections,
  medicalRecords,
  medicalServices,
  serviceProviders,
  serviceTypes,
} from "../schemas";
import {
  invoiceCreateInputSchema,
  invoiceServiceIdsSchema,
  nonNegativeAmountSchema,
  positiveIdSchema,
} from "./validation";
import { getGridPage } from "./gridList";
import type { GridListOptions } from "./gridListTypes";
import { gridListOptionsSchema } from "./validation";

export async function listBillingInvoices() {
  const rows = await db.select({
    id: billingInvoices.id,
    reference: billingInvoices.reference,
    medicalRecordId: billingInvoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    collectionId: billingInvoices.collectionId,
    collectionReference: invoiceCollections.reference,
    collected: invoiceCollections.collected,
  })
    .from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(billingInvoices.collectionId, invoiceCollections.id))
    .orderBy(desc(billingInvoices.issueDate));

  return rows.map((row) => ({ ...row, collected: Boolean(row.collected) }));
}

const INVOICE_SORT_KEYS = ["reference", "record", "issueDate", "totalAmount", "collection"] as const;

export async function listBillingInvoicesPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const filters = options.filters ?? {};
  const reference = filters.reference?.trim() ?? "";
  const record = filters.record?.trim() ?? "";
  const cashed = filters.cashed === "true" || filters.cashed === "false" ? filters.cashed : "";
  const conditions = [
    reference ? sql`instr(lower('INV-' || cast(${billingInvoices.reference} as text)), lower(${reference})) > 0` : undefined,
    record ? or(
      sql`instr(lower(${medicalRecords.reference}), lower(${record})) > 0`,
      sql`instr(lower(${medicalRecords.accidentType}), lower(${record})) > 0`,
      sql`instr(lower(${medicalRecords.accidentType} || '-' || substr(cast(${medicalRecords.reference} as text), 1, length(cast(${medicalRecords.reference} as text)) - 2) || '-' || substr(cast(${medicalRecords.reference} as text), -2)), lower(${record})) > 0`,
    ) : undefined,
    cashed === "true" ? eq(invoiceCollections.collected, true)
      : cashed === "false" ? or(eq(invoiceCollections.collected, false), isNull(invoiceCollections.collected)) : undefined,
  ];
  const condition = and(...conditions);
  const [countRow] = await db.select({ total: count() })
    .from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(billingInvoices.collectionId, invoiceCollections.id))
    .where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isInvoiceSortKey(options.sort) ? options.sort : "issueDate";
  const sortColumn = sort === "reference" ? billingInvoices.reference
    : sort === "record" ? medicalRecords.reference
      : sort === "totalAmount" ? billingInvoices.totalAmount
        : sort === "collection" ? invoiceCollections.collected : billingInvoices.issueDate;
  const rows = await db.select({
    id: billingInvoices.id,
    reference: billingInvoices.reference,
    medicalRecordId: billingInvoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    collectionId: billingInvoices.collectionId,
    collectionReference: invoiceCollections.reference,
    collected: invoiceCollections.collected,
  })
    .from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(billingInvoices.collectionId, invoiceCollections.id))
    .where(condition)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(billingInvoices.id))
    .limit(pageSize).offset(offset);
  return {
    rows: rows.map((row) => ({ ...row, collected: Boolean(row.collected) })),
    totalCount,
    page,
    pageSize,
    filters: { reference, record, cashed },
    sort,
    sortDesc: options.sortDesc !== false,
  };
}

function isInvoiceSortKey(value: unknown): value is typeof INVOICE_SORT_KEYS[number] {
  return INVOICE_SORT_KEYS.some((key) => key === value);
}

export async function getBillingInvoice(idValue: number) {
  const id = positiveIdSchema.parse(idValue);
  const [invoice] = await db.select({
    id: billingInvoices.id,
    reference: billingInvoices.reference,
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    collectionId: billingInvoices.collectionId,
    collectionReference: invoiceCollections.reference,
    collected: invoiceCollections.collected,
  })
    .from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(billingInvoices.collectionId, invoiceCollections.id))
    .where(eq(billingInvoices.id, id));
  if (!invoice) return null;

  return { ...invoice, collected: Boolean(invoice.collected) };
}

export async function listBillingInvoiceServicesPage(invoiceIdValue: number, options: GridListOptions = {}) {
  const invoiceId = positiveIdSchema.parse(invoiceIdValue);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(medicalServices)
    .where(eq(medicalServices.invoiceId, invoiceId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const services = await db.select({
    id: medicalServices.id,
    serviceType: serviceTypes.label,
    provider: serviceProviders.label,
    date: medicalServices.date,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
  })
    .from(medicalServices)
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .where(eq(medicalServices.invoiceId, invoiceId))
    .orderBy(asc(medicalServices.date), asc(medicalServices.id))
    .limit(pageSize).offset(offset);
  return { rows: services, totalCount, page, pageSize };
}

export async function listAvailableBillingInvoices(collectionId?: number) {
  if (collectionId !== undefined) collectionId = positiveIdSchema.parse(collectionId);
  const conditions = collectionId === undefined
    ? isNull(billingInvoices.collectionId)
    : and(isNull(billingInvoices.collectionId), eq(billingInvoices.collectionId, collectionId));
  return db.select({
    id: billingInvoices.id,
    medicalRecordId: billingInvoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    medicalRecordType: medicalRecords.accidentType,
    reference: billingInvoices.reference,
    issueDate: billingInvoices.issueDate,
    totalAmount: billingInvoices.totalAmount,
    insuranceProviderId: insurancePolicies.insuranceProviderId,
    insuranceProvider: insuranceProviders.label,
    collectionId: billingInvoices.collectionId,
  })
    .from(billingInvoices)
    .innerJoin(medicalRecords, eq(billingInvoices.medicalRecordId, medicalRecords.id))
    .innerJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .innerJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .where(conditions)
    .orderBy(desc(billingInvoices.issueDate));
}

export async function listInvoiceCreationRecords() {
  return db.select({
    id: medicalRecords.id,
    reference: medicalRecords.reference,
    type: medicalRecords.accidentType,
    victimFirstName: medicalRecords.victimFirstName,
    victimLastName: medicalRecords.victimLastName,
  }).from(medicalRecords).orderBy(desc(medicalRecords.accidentDate));
}

export async function listUninvoicedServices(recordId: number) {
  recordId = positiveIdSchema.parse(recordId);
  return db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    serviceType: serviceTypes.label,
    provider: serviceProviders.label,
    date: medicalServices.date,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
  }).from(medicalServices)
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .where(and(eq(medicalServices.medicalRecordId, recordId), isNull(medicalServices.invoiceId)))
    .orderBy(asc(medicalServices.date));
}

export async function listUninvoicedServicesPage(recordIdValue: number, options: GridListOptions = {}) {
  const recordId = positiveIdSchema.parse(recordIdValue);
  options = gridListOptionsSchema.parse(options);
  const condition = and(eq(medicalServices.medicalRecordId, recordId), isNull(medicalServices.invoiceId));
  const [countRow] = await db.select({ total: count() }).from(medicalServices).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const rows = await db.select({
    id: medicalServices.id,
    medicalRecordId: medicalServices.medicalRecordId,
    serviceType: serviceTypes.label,
    provider: serviceProviders.label,
    date: medicalServices.date,
    paymentAmount: medicalServices.paymentAmount,
    billingAmount: medicalServices.billingAmount,
    taxRate: medicalServices.taxRate,
  }).from(medicalServices)
    .innerJoin(serviceTypes, eq(medicalServices.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(medicalServices.serviceProviderId, serviceProviders.id))
    .where(condition)
    .orderBy(asc(medicalServices.date), asc(medicalServices.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize };
}

export async function createBillingInvoice(
  medicalRecordIdValue: number,
  servicesValue: { id: number; paymentAmount: number; billingAmount: number; taxRate: number }[],
) {
  const { medicalRecordId, services: parsedServices } = invoiceCreateInputSchema.parse({
    medicalRecordId: medicalRecordIdValue,
    services: servicesValue,
  });
  const services = parsedServices.map((service) => ({
    ...service,
    paymentAmount: roundCurrency(service.paymentAmount),
    billingAmount: roundCurrency(service.billingAmount),
    taxRate: roundCurrency(service.taxRate),
  }));

  return db.transaction((tx) => {
    const ids = services.map(({ id }) => id);
    const existing = tx.select({
      id: medicalServices.id,
      recordId: medicalServices.medicalRecordId,
      invoiceId: medicalServices.invoiceId,
    }).from(medicalServices).where(inArray(medicalServices.id, ids)).all();
    if (existing.length !== services.length) throw new Error("One or more selected services were not found.");
    if (existing.some((service) => service.recordId !== medicalRecordId || service.invoiceId !== null)) {
      throw new Error("Selected services must belong to this record and have no invoice.");
    }

    const issueDate = new Date();
    const year = String(issueDate.getFullYear()).slice(-2);
    const yearStart = Number(`${year}00000000`);
    const yearEnd = Number(`${year}99999999`);
    const references = tx.select({ reference: billingInvoices.reference }).from(billingInvoices)
      .where(and(gte(billingInvoices.reference, yearStart), lte(billingInvoices.reference, yearEnd))).all();
    const sequence = references.reduce((max, invoice) => Math.max(max, invoice.reference % 1_000_000), 0) + 1;
    if (sequence > 999_999) throw new Error("The yearly invoice reference limit has been reached.");
    const reference = Number(`${year}${String(issueDate.getMonth() + 1).padStart(2, "0")}${String(sequence).padStart(6, "0")}`);

    for (const service of services) {
      tx.update(medicalServices).set({
        paymentAmount: service.paymentAmount,
        billingAmount: service.billingAmount,
        taxRate: service.taxRate,
      }).where(eq(medicalServices.id, service.id)).run();
    }
    const totalAmount = roundCurrency(services.reduce((total, service) => total + service.billingAmount, 0));
    const [invoice] = tx.insert(billingInvoices).values({ medicalRecordId, reference, issueDate, totalAmount }).returning().all();
    if (!invoice) throw new Error("The invoice could not be created.");
    tx.update(medicalServices).set({ invoiceId: invoice.id }).where(inArray(medicalServices.id, ids)).run();
    return invoice;
  });
}

export async function createBillingInvoicesForServices(serviceIds: number[]) {
  serviceIds = invoiceServiceIdsSchema.parse(serviceIds);
  const rows = await db.select().from(medicalServices).where(inArray(medicalServices.id, serviceIds));
  const groups = new Map<number, typeof rows>();
  for (const row of rows) groups.set(row.medicalRecordId, [...(groups.get(row.medicalRecordId) ?? []), row]);
  if (groups.size !== 1) throw new Error("All selected services must belong to one medical record.");
  const recordId = [...groups.keys()][0];
  if (!recordId) throw new Error("Medical record is required.");
  return createBillingInvoice(recordId, rows.map(({ id, paymentAmount, billingAmount, taxRate }) => ({ id, paymentAmount, billingAmount, taxRate })));
}

export async function updateBillingInvoice(idValue: number, totalAmountValue: number) {
  const id = positiveIdSchema.parse(idValue);
  const totalAmount = roundCurrency(nonNegativeAmountSchema.parse(totalAmountValue));
  const [invoice] = await db.update(billingInvoices).set({ totalAmount }).where(eq(billingInvoices.id, id)).returning();
  return invoice ?? null;
}

export async function deleteBillingInvoice(idValue: number) {
  const id = positiveIdSchema.parse(idValue);
  return db.transaction((tx) => {
    const [invoice] = tx.select().from(billingInvoices).where(eq(billingInvoices.id, id)).all();
    if (!invoice) return null;
    if (invoice.collectionId !== null) throw new Error("Remove the invoice from its collection before deleting it.");
    tx.update(medicalServices).set({ invoiceId: null }).where(eq(medicalServices.invoiceId, id)).run();
    const [deleted] = tx.delete(billingInvoices).where(eq(billingInvoices.id, id)).returning().all();
    return deleted ?? null;
  });
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
