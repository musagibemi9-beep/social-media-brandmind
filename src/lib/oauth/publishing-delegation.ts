/** Pure boundary rules for delegating a BrandMind OAuth publish action to the
 * same-origin internal publishing API. Never send bearer credentials to an
 * unrelated host, including a misconfigured NEXT_PUBLIC_APP_URL. */
export function readOAuthBearer(header: string | null): string | null {
  if (!header) return null;
  return /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header.trim())?.[1] ?? null;
}

export function isAuthorizedToPublish(scopes: ReadonlySet<string>): boolean {
  return scopes.has("brandmind:publish") || scopes.has("brandmind:write");
}

export function internalPublishingUrl(oauthResourceOrigin: string, configuredAppUrl: string): URL | null {
  try {
    const origin = new URL(oauthResourceOrigin);
    const app = new URL(configuredAppUrl);
    if (app.username || app.password || origin.username || origin.password) return null;
    if (origin.origin !== app.origin) return null;
    const localhost = app.hostname === "localhost" || app.hostname === "127.0.0.1";
    if (app.protocol !== "https:" && !(localhost && app.protocol === "http:")) return null;
    return new URL("/api/publishing/publish-now", app.origin);
  } catch {
    return null;
  }
}
