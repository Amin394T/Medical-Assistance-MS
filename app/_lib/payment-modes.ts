export const paymentModes = [
  { value: "", label: "Non Précisé" },
  { value: "CHQ", label: "Chèque" },
  { value: "VRM", label: "Virement" },
  { value: "CSH", label: "Espèces" },
] as const;

export function formatPaymentMode(value: unknown) {
  return paymentModes.find((mode) => mode.value === value)?.label ?? "—";
}
