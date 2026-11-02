const SENSITIVE_KEY = /(token|secret|authorization|cookie|password|code[_-]?verifier|client[_-]?secret|access[_-]?key|api[_-]?key)/i;
const MAX_STRING = 700;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (value == null || typeof value === "boolean" || typeof value === "number") return value;

  if (typeof value === "string") {
    return value.length > MAX_STRING ? value.slice(0, MAX_STRING) + "…" : value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => sanitizeValue(item, depth + 1));
  }

  if (typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, 50)) {
      output[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : sanitizeValue(item, depth + 1);
    }
    return output;
  }

  return String(value).slice(0, MAX_STRING);
}

export function sanitizeOperationalDetails(
  details: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  return (sanitizeValue(details ?? {}) as Record<string, unknown>) ?? {};
}
