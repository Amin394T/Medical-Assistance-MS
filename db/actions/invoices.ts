"use server";

import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";

import { db } from "../index";
import {
  invoices,
  insurancePolicies,
  insuranceProviders,
  invoiceCollections,
  medicalRecords,
  medicalCertificates,
  services,
  serviceProviders,
  serviceTypes,
} from "../schemas";
import { ensureInvoiceFilePath } from "../library/generated-file-paths";
import {
  invoiceCreateInputSchema,
  invoiceServiceIdsSchema,
  nonNegativeAmountSchema,
  positiveIdSchema,
} from "../library/validation";
import { getGridPage } from "../library/gridList";
import type { GridListOptions } from "../library/gridListTypes";
import { gridListOptionsSchema } from "../library/validation";

export async function listInvoices() {
  const rows = await db.select({
    id: invoices.id,
    reference: invoices.reference,
    medicalRecordId: invoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    issueDate: invoices.issueDate,
    totalAmount: invoices.totalAmount,
    collectionId: invoices.collectionId,
    collectionReference: invoiceCollections.reference,
    collected: invoiceCollections.collected,
  })
    .from(invoices)
    .innerJoin(medicalRecords, eq(invoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(invoices.collectionId, invoiceCollections.id))
    .orderBy(desc(invoices.issueDate));

  return rows.map((row) => ({ ...row, collected: Boolean(row.collected) }));
}

const INVOICE_SORT_KEYS = ["reference", "record", "issueDate", "totalAmount", "collection", "file"] as const;

export async function listInvoicesPage(options: GridListOptions = {}) {
  options = gridListOptionsSchema.parse(options);
  const filters = options.filters ?? {};
  const reference = filters.reference?.trim() ?? "";
  const record = filters.record?.trim() ?? "";
  const cashed = filters.cashed === "true" || filters.cashed === "false" ? filters.cashed : "";
  const conditions = [
    reference ? sql`instr(lower('INV-' || cast(${invoices.reference} as text)), lower(${reference})) > 0` : undefined,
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
    .from(invoices)
    .innerJoin(medicalRecords, eq(invoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(invoices.collectionId, invoiceCollections.id))
    .where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const sort = isInvoiceSortKey(options.sort) ? options.sort : "issueDate";
  const sortColumn = sort === "reference" ? invoices.reference
    : sort === "record" ? medicalRecords.reference
      : sort === "totalAmount" ? invoices.totalAmount
        : sort === "collection" ? invoiceCollections.collected
          : sort === "file" ? invoices.id : invoices.issueDate;
  const rows = await db.select({
    id: invoices.id,
    reference: invoices.reference,
    medicalRecordId: invoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    issueDate: invoices.issueDate,
    totalAmount: invoices.totalAmount,
    collectionId: invoices.collectionId,
    collectionReference: invoiceCollections.reference,
    collected: invoiceCollections.collected,
    filePath: invoices.filePath,
  })
    .from(invoices)
    .innerJoin(medicalRecords, eq(invoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(invoices.collectionId, invoiceCollections.id))
    .where(condition)
    .orderBy(options.sortDesc === false ? asc(sortColumn) : desc(sortColumn), asc(invoices.id))
    .limit(pageSize).offset(offset);
  const rowsWithFilenames = await Promise.all(rows.map(async ({ filePath, ...row }) => {
    const storedPath = filePath ?? await ensureInvoiceFilePath(row.id);
    if (!storedPath) throw new Error("The invoice file could not be found.");
    const fileName = storedPath.split("/").at(-1);
    if (!fileName) throw new Error("The invoice filename is invalid.");
    return { ...row, fileName, collected: Boolean(row.collected) };
  }));
  return {
    rows: rowsWithFilenames,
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

export async function getInvoice(idValue: number) {
  const id = positiveIdSchema.parse(idValue);
  const [invoice] = await db.select({
    id: invoices.id,
    reference: invoices.reference,
    medicalRecordReference: medicalRecords.reference,
    accidentType: medicalRecords.accidentType,
    issueDate: invoices.issueDate,
    totalAmount: invoices.totalAmount,
    collectionId: invoices.collectionId,
    collectionReference: invoiceCollections.reference,
    collected: invoiceCollections.collected,
  })
    .from(invoices)
    .innerJoin(medicalRecords, eq(invoices.medicalRecordId, medicalRecords.id))
    .leftJoin(invoiceCollections, eq(invoices.collectionId, invoiceCollections.id))
    .where(eq(invoices.id, id));
  if (!invoice) return null;

  return { ...invoice, collected: Boolean(invoice.collected) };
}

export async function listInvoiceServicesPage(invoiceIdValue: number, options: GridListOptions = {}) {
  const invoiceId = positiveIdSchema.parse(invoiceIdValue);
  options = gridListOptionsSchema.parse(options);
  const [countRow] = await db.select({ total: count() }).from(services)
    .where(eq(services.invoiceId, invoiceId));
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const medicalServices = await db.select({
    id: services.id,
    serviceType: serviceTypes.label,
    provider: serviceProviders.label,
    date: services.date,
    paymentAmount: services.paymentAmount,
    billingAmount: services.billingAmount,
    taxRate: services.taxRate,
  })
    .from(services)
    .innerJoin(serviceTypes, eq(services.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(services.serviceProviderId, serviceProviders.id))
    .where(eq(services.invoiceId, invoiceId))
    .orderBy(asc(services.date), asc(services.id))
    .limit(pageSize).offset(offset);
  return { rows: medicalServices, totalCount, page, pageSize };
}

export async function listAvailableInvoices(collectionId?: number) {
  if (collectionId !== undefined) collectionId = positiveIdSchema.parse(collectionId);
  const conditions = collectionId === undefined
    ? isNull(invoices.collectionId)
    : and(isNull(invoices.collectionId), eq(invoices.collectionId, collectionId));
  return db.select({
    id: invoices.id,
    medicalRecordId: invoices.medicalRecordId,
    medicalRecordReference: medicalRecords.reference,
    medicalRecordType: medicalRecords.accidentType,
    reference: invoices.reference,
    issueDate: invoices.issueDate,
    totalAmount: invoices.totalAmount,
    insuranceProviderId: insurancePolicies.insuranceProviderId,
    insuranceProvider: insuranceProviders.label,
    collectionId: invoices.collectionId,
  })
    .from(invoices)
    .innerJoin(medicalRecords, eq(invoices.medicalRecordId, medicalRecords.id))
    .innerJoin(insurancePolicies, eq(medicalRecords.policyId, insurancePolicies.id))
    .innerJoin(insuranceProviders, eq(insurancePolicies.insuranceProviderId, insuranceProviders.id))
    .where(conditions)
    .orderBy(desc(invoices.issueDate));
}

export async function listInvoiceCreationRecords() {
  return db.select({
    id: medicalRecords.id,
    reference: medicalRecords.reference,
    type: medicalRecords.accidentType,
    victimFirstName: medicalRecords.victimFirstName,
    victimLastName: medicalRecords.victimLastName,
  }).from(medicalRecords)
    .where(and(
      isNotNull(medicalRecords.policyId),
      inArray(medicalRecords.id, db.select({ medicalRecordId: medicalCertificates.medicalRecordId }).from(medicalCertificates)),
    ))
    .orderBy(desc(medicalRecords.accidentDate));
}

export async function listUninvoicedServices(recordId: number) {
  recordId = positiveIdSchema.parse(recordId);
  return db.select({
    id: services.id,
    medicalRecordId: services.medicalRecordId,
    serviceType: serviceTypes.label,
    provider: serviceProviders.label,
    date: services.date,
    paymentAmount: services.paymentAmount,
    billingAmount: services.billingAmount,
    taxRate: services.taxRate,
  }).from(services)
    .innerJoin(serviceTypes, eq(services.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(services.serviceProviderId, serviceProviders.id))
    .where(and(eq(services.medicalRecordId, recordId), isNull(services.invoiceId)))
    .orderBy(asc(services.date));
}

export async function listUninvoicedServicesPage(recordIdValue: number, options: GridListOptions = {}) {
  const recordId = positiveIdSchema.parse(recordIdValue);
  options = gridListOptionsSchema.parse(options);
  const condition = and(eq(services.medicalRecordId, recordId), isNull(services.invoiceId));
  const [countRow] = await db.select({ total: count() }).from(services).where(condition);
  const totalCount = countRow?.total ?? 0;
  const { page, pageSize, offset } = getGridPage(totalCount, options);
  const rows = await db.select({
    id: services.id,
    medicalRecordId: services.medicalRecordId,
    serviceType: serviceTypes.label,
    provider: serviceProviders.label,
    date: services.date,
    paymentAmount: services.paymentAmount,
    billingAmount: services.billingAmount,
    taxRate: services.taxRate,
  }).from(services)
    .innerJoin(serviceTypes, eq(services.serviceTypeId, serviceTypes.id))
    .innerJoin(serviceProviders, eq(services.serviceProviderId, serviceProviders.id))
    .where(condition)
    .orderBy(asc(services.date), asc(services.id))
    .limit(pageSize).offset(offset);
  return { rows, totalCount, page, pageSize };
}

export async function createInvoice(
  medicalRecordIdValue: number,
  servicesValue: { id: number; paymentAmount: number; billingAmount: number; taxRate: number }[],
) {
  const { medicalRecordId, services: parsedServices } = invoiceCreateInputSchema.parse({
    medicalRecordId: medicalRecordIdValue,
    services: servicesValue,
  });
  const medicalServices = parsedServices.map((service) => ({
    ...service,
    paymentAmount: roundCurrency(service.paymentAmount),
    billingAmount: roundCurrency(service.billingAmount),
    taxRate: roundCurrency(service.taxRate),
  }));

  const { invoice, originalServiceValues } = db.transaction((tx) => {
    const [record] = tx.select({ policyId: medicalRecords.policyId }).from(medicalRecords)
      .where(eq(medicalRecords.id, medicalRecordId)).all();
    if (!record) throw new Error("Medical record not found.");
    if (record.policyId === null) throw new Error("An insurance policy is required before billing this medical record.");

    const [certificate] = tx.select({ id: medicalCertificates.id }).from(medicalCertificates)
      .where(eq(medicalCertificates.medicalRecordId, medicalRecordId)).limit(1).all();
    if (!certificate) throw new Error("Medical record must have at least one certificate before it can be billed.");

    const ids = medicalServices.map(({ id }) => id);
    const existing = tx.select({
      id: services.id,
      recordId: services.medicalRecordId,
      invoiceId: services.invoiceId,
      paymentAmount: services.paymentAmount,
      billingAmount: services.billingAmount,
      taxRate: services.taxRate,
    }).from(services).where(inArray(services.id, ids)).all();
    if (existing.length !== medicalServices.length) throw new Error("One or more selected services were not found.");
    if (existing.some((service) => service.recordId !== medicalRecordId || service.invoiceId !== null)) {
      throw new Error("Selected services must belong to this record and have no invoice.");
    }

    const issueDate = new Date();
    const year = String(issueDate.getFullYear()).slice(-2);
    const yearStart = Number(`${year}00000000`);
    const yearEnd = Number(`${year}99999999`);
    const references = tx.select({ reference: invoices.reference }).from(invoices)
      .where(and(gte(invoices.reference, yearStart), lte(invoices.reference, yearEnd))).all();
    const sequence = references.reduce((max, invoice) => Math.max(max, invoice.reference % 1_000_000), 0) + 1;
    if (sequence > 999_999) throw new Error("The yearly invoice reference limit has been reached.");
    const reference = Number(`${year}${String(issueDate.getMonth() + 1).padStart(2, "0")}${String(sequence).padStart(6, "0")}`);

    for (const service of medicalServices) {
      tx.update(services).set({
        paymentAmount: service.paymentAmount,
        billingAmount: service.billingAmount,
        taxRate: service.taxRate,
      }).where(eq(services.id, service.id)).run();
    }
    const totalAmount = roundCurrency(medicalServices.reduce((total, service) => total + service.billingAmount, 0));
    const [invoice] = tx.insert(invoices).values({ medicalRecordId, reference, issueDate, totalAmount }).returning().all();
    if (!invoice) throw new Error("The invoice could not be created.");
    tx.update(services).set({ invoiceId: invoice.id }).where(inArray(services.id, ids)).run();
    return { invoice, originalServiceValues: existing };
  });
  try {
    await ensureInvoiceFilePath(invoice.id);
    return invoice;
  } catch (error) {
    db.transaction((tx) => {
      for (const service of originalServiceValues) {
        tx.update(services).set({
          invoiceId: null,
          paymentAmount: service.paymentAmount,
          billingAmount: service.billingAmount,
          taxRate: service.taxRate,
        }).where(eq(services.id, service.id)).run();
      }
      tx.delete(invoices).where(eq(invoices.id, invoice.id)).run();
    });
    throw error;
  }
}

export async function createInvoicesForServices(serviceIds: number[]) {
  serviceIds = invoiceServiceIdsSchema.parse(serviceIds);
  const rows = await db.select().from(services).where(inArray(services.id, serviceIds));
  const groups = new Map<number, typeof rows>();
  for (const row of rows) groups.set(row.medicalRecordId, [...(groups.get(row.medicalRecordId) ?? []), row]);
  if (groups.size !== 1) throw new Error("All selected services must belong to one medical record.");
  const recordId = [...groups.keys()][0];
  if (!recordId) throw new Error("Medical record is required.");
  return createInvoice(recordId, rows.map(({ id, paymentAmount, billingAmount, taxRate }) => ({ id, paymentAmount, billingAmount, taxRate })));
}

export async function updateInvoice(idValue: number, totalAmountValue: number) {
  const id = positiveIdSchema.parse(idValue);
  const totalAmount = roundCurrency(nonNegativeAmountSchema.parse(totalAmountValue));
  const [invoice] = await db.update(invoices).set({ totalAmount }).where(eq(invoices.id, id)).returning();
  return invoice ?? null;
}

export async function deleteInvoice(idValue: number) {
  const id = positiveIdSchema.parse(idValue);
  return db.transaction((tx) => {
    const [invoice] = tx.select().from(invoices).where(eq(invoices.id, id)).all();
    if (!invoice) return null;
    if (invoice.collectionId !== null) throw new Error("Remove the invoice from its collection before deleting it.");
    tx.update(services).set({ invoiceId: null }).where(eq(services.invoiceId, id)).run();
    const [deleted] = tx.delete(invoices).where(eq(invoices.id, id)).returning().all();
    return deleted ?? null;
  });
}

function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
