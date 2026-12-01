export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Array.isArray narrows to any[]; this keeps the items unknown until they are checked.
export function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}
