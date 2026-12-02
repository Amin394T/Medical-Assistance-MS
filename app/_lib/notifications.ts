export type NotificationType = "success" | "error";

export type Notification = { message: string; type: NotificationType };
export const notificationEventName = "medical-assistance:notification";

export function notify(message: string, type: NotificationType = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<Notification>(notificationEventName, { detail: { message, type } }));
}

export function notifyError(error: unknown, fallback: string) {
  const message = getValidationMessage(error) ?? (error instanceof Error && error.message ? error.message : fallback);
  notify(/foreign key constraint failed/i.test(message) ? "This data is used" : message, "error");
}

type ValidationIssue = {
  code: string;
  message: string;
  path: (string | number)[];
  expected?: string;
  received?: string;
  format?: string;
  origin?: string;
  minimum?: number;
  maximum?: number;
  inclusive?: boolean;
};

function getValidationMessage(error: unknown) {
  const issues = getValidationIssues(error);
  if (!issues?.length) return null;

  const lines = [...new Set(issues.map((issue) => {
    const path = issue.path.filter((part): part is string => typeof part === "string")
      .map(formatFieldName)
      .join(" / ");
    const detail = formatValidationDetail(issue);
    return path ? `${path}: ${detail}` : detail;
  }))];
  const visibleLines = lines.slice(0, 4);
  if (lines.length > visibleLines.length) {
    visibleLines.push(`And ${lines.length - visibleLines.length} more validation errors.`);
  }
  return visibleLines.length === 1 ? visibleLines[0] : `Please correct:\n${visibleLines.join("\n")}`;
}

function getValidationIssues(error: unknown): ValidationIssue[] | null {
  if (!(error instanceof Error)) return null;

  const issues = (error as Error & { issues?: unknown }).issues;
  if (Array.isArray(issues) && issues.every(isValidationIssue)) return issues;

  const message = error.message.trimStart();
  if (!message.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(message);
    return Array.isArray(parsed) && parsed.every(isValidationIssue) ? parsed : null;
  } catch {
    return null;
  }
}

function isValidationIssue(value: unknown): value is ValidationIssue {
  if (!value || typeof value !== "object") return false;
  const issue = value as Partial<ValidationIssue>;
  return typeof issue.code === "string" &&
    typeof issue.message === "string" &&
    Array.isArray(issue.path) &&
    issue.path.every((part) => typeof part === "string" || typeof part === "number");
}

function formatValidationDetail(issue: ValidationIssue) {
  switch (issue.code) {
    case "invalid_type":
      if (issue.received === "undefined" || issue.received === "null") return "This field is required.";
      if (issue.expected === "number") return "Enter a valid number.";
      if (issue.expected === "date") return "Enter a valid date.";
      if (issue.expected === "string") return "Enter text.";
      return "Invalid value.";
    case "invalid_format":
      return issue.format === "email" ? "Enter a valid email address." : "Check the format.";
    case "invalid_value":
      return "Choose a valid option.";
    case "too_small":
      if (issue.origin === "array") return "Select at least one item.";
      if (issue.origin === "number" && issue.minimum === 0 && issue.inclusive === false) return "This field is required.";
      if (issue.origin === "number" && issue.minimum === 0) return "Must be zero or greater.";
      if (issue.origin === "string" && issue.minimum === 1) return "This field is required.";
      return issue.message;
    case "too_big":
      return issue.origin === "number" ? `Must be no more than ${issue.maximum}.` : issue.message;
    default:
      return issue.message;
  }
}

function formatFieldName(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\bIds\b/g, "IDs")
    .replace(/\bId\b/g, "ID")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
