export const paymentModes = [
  { value: "", label: "Not specified" },
  { value: "CHQ", label: "Check" },
  { value: "VRM", label: "Transfer" },
  { value: "CSH", label: "Cash" },
] as const;

export function formatPaymentMode(value: unknown) {
  return paymentModes.find((mode) => mode.value === value)?.label ?? "—";
}
