export const medicalDocumentTypeValues = ["DECL", "PEC", "VERI", "CLOT", "OUVE"] as const;
export type MedicalDocumentType = typeof medicalDocumentTypeValues[number];

export const medicalDocumentTypeLabels: Record<MedicalDocumentType, string> = {
  DECL: "Record File",
  PEC: "Coverage",
  VERI: "Verification",
  CLOT: "Closing Letter",
  OUVE: "Opening Letter",
};

export function normalizeMedicalDocumentType(value: string): MedicalDocumentType {
  switch (value) {
    case "FILE":
    case "DECL":
      return "DECL";
    case "COVE":
    case "PEC":
      return "PEC";
    case "VERI":
      return "VERI";
    case "CLOS":
    case "CLOT":
      return "CLOT";
    case "OPEN":
    case "OUVE":
      return "OUVE";
    default:
      throw new Error(`Unknown medical document type: ${value}`);
  }
}
