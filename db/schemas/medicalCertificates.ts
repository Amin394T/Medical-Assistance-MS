import { sqliteTable, integer, real, text } from "drizzle-orm/sqlite-core";

import { medicalRecords } from "./medicalRecords";

export const medicalCertificates = sqliteTable("medical_certificates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  medicalRecordId: integer("medical_record_id").notNull().references(() => medicalRecords.id),
  type: text("type", { enum: ["INIT", "PROL", "AGGR", "ABLA", "RECO", "WORK", "RELA"] }).notNull(),
  compensationRate: real("compensation_rate"),
  dayCount: integer("day_count").notNull(),
  startDate: integer("start_date", { mode: "timestamp" }).notNull(),
  endDate: integer("end_date", { mode: "timestamp" }).notNull(),
  observation: text("observation"),
  filePath: text("file_path"),
});

export type MedicalCertificate = Omit<typeof medicalCertificates.$inferSelect, "medicalRecordId">;
export type NewMedicalCertificate = Omit<typeof medicalCertificates.$inferInsert, "medicalRecordId">;
