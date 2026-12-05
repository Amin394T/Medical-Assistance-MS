import { sqliteTable, integer, real, text } from "drizzle-orm/sqlite-core";

import { invoices } from "./invoices";
import { invoiceSettlements } from "./invoiceSettlements";
import { medicalRecords } from "./medicalRecords";
import { serviceProviders } from "./serviceProviders";
import { serviceTypes } from "./serviceTypes";

export const services = sqliteTable("services", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  medicalRecordId: integer("medical_record_id").notNull().references(() => medicalRecords.id),
  serviceProviderId: integer("service_provider_id").notNull().references(() => serviceProviders.id),
  serviceTypeId: integer("service_type_id").notNull().references(() => serviceTypes.id),
  date: integer("date", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  observation: text("observation"),
  invoiceId: integer("invoice_id").references(() => invoices.id),
  settlementId: integer("settlement_id").references(() => invoiceSettlements.id),
  place: text("place"),
  paymentAmount: real("payment_amount").notNull(),
  billingAmount: real("billing_amount").notNull(),
  taxRate: real("tax_rate").notNull(),
});

export type Service = Omit<typeof services.$inferSelect, "medicalRecordId">;
export type NewService = Omit<typeof services.$inferInsert, "medicalRecordId">;
