export const CANONICAL_INTEGRATION_ORIGIN = "https://arstarcom.vercel.app";

export const APPROVED_INTEGRATION_ORIGINS = [
  "https://arstarcom.vercel.app",
  "https://social-media-brandmind.vercel.app",
] as const;

export function isApprovedIntegrationOrigin(
  origin: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password || origin !== parsed.origin) {
    return false;
  }
  if ((APPROVED_INTEGRATION_ORIGINS as readonly string[]).includes(parsed.origin)) {
    return true;
  }
  if (
    env.NODE_ENV === "development" &&
    (parsed.origin === "http://localhost:3000" || parsed.origin === "http://127.0.0.1:3000")
  ) {
    return true;
  }
  const configured = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (configured) {
    try {
      const app = new URL(configured);
      if (app.protocol === "https:" && !app.username && !app.password && parsed.origin === app.origin) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export function resolveIntegrationOrigin(
  request: { nextUrl?: { origin?: string }; url: string },
  env: Record<string, string | undefined> = process.env,
): string {
  const candidate = request.nextUrl?.origin ?? new URL(request.url).origin;
  return isApprovedIntegrationOrigin(candidate, env) ? candidate : CANONICAL_INTEGRATION_ORIGIN;
}
