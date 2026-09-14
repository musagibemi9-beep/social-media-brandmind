export function formatBrandBrainAutoSetupValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not detected";
  if (Array.isArray(value)) {
    const values = value.filter(
      (item): item is string => typeof item === "string" && Boolean(item.trim()),
    );
    return values.length ? values.join(", ") : "Not detected";
  }
  if (typeof value === "object") {
    try {
      const serialized = JSON.stringify(value);
      return serialized ?? "Not detected";
    } catch {
      return "Not detected";
    }
  }
  return String(value);
}
