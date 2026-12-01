export type NotificationType = "success" | "error";

export type Notification = { message: string; type: NotificationType };
export const notificationEventName = "medical-assistance:notification";

export function notify(message: string, type: NotificationType = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<Notification>(notificationEventName, { detail: { message, type } }));
}

export function notifyError(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  notify(/foreign key constraint failed/i.test(message) ? "This data is used" : message, "error");
}
