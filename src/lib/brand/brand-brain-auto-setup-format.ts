export function formatBrandBrainAutoSetupValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not detected";
  if (Array.isArray(value)) {
    const values = value.filter((item): item is string => typeof item === "string" && item.trim());
    return values.length ? values.join(", ") : "Not detected";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "Not detected";
    }
  }
  return String(value);
}
