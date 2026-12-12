import { eq } from "drizzle-orm";

import { db } from "../index";
import { medicalRecords } from "../schemas";

export type DatabaseTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function touchMedicalRecord(tx: DatabaseTransaction, recordId: number) {
  const [record] = tx
    .update(medicalRecords)
    .set({ lastUpdated: new Date(), lastUpdater: "USER" })
    .where(eq(medicalRecords.id, recordId))
    .returning({ id: medicalRecords.id })
    .all();
  if (!record) throw new Error("Medical record not found.");
}

export function assertMedicalRecordOpen(tx: DatabaseTransaction, recordId: number) {
  const [record] = tx
    .select({ status: medicalRecords.status })
    .from(medicalRecords)
    .where(eq(medicalRecords.id, recordId))
    .all();
  if (!record) throw new Error("Medical record not found.");
  if (record.status === "CLS") throw new Error("Closed medical records cannot be modified.");
}
