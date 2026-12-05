const billingReferencePrefixes = {
  invoice: "INV",
  collection: "COL",
  settlement: "SET",
} as const;

export type BillingReferenceType = keyof typeof billingReferencePrefixes;

export function formatBillingReference(type: BillingReferenceType, reference: number) {
  return `${billingReferencePrefixes[type]}-${reference}`;
}
