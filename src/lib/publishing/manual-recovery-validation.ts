export type ManualPublishingResolution = "published" | "failed";

type DomainRule = {
  exact?: readonly string[];
  rootOrSubdomain?: readonly string[];
};

const PROVIDER_HOST_RULES: Record<string, DomainRule> = {
  facebook: { exact: ["fb.watch"], rootOrSubdomain: ["facebook.com"] },
  instagram: { rootOrSubdomain: ["instagram.com"] },
  linkedin: { rootOrSubdomain: ["linkedin.com"] },
  x: { rootOrSubdomain: ["x.com", "twitter.com"] },
  bluesky: { rootOrSubdomain: ["bsky.app"] },
  threads: { rootOrSubdomain: ["threads.net", "threads.com"] },
  tiktok: { rootOrSubdomain: ["tiktok.com"] },
  youtube: { exact: ["youtu.be"], rootOrSubdomain: ["youtube.com"] },
  pinterest: { exact: ["pin.it"], rootOrSubdomain: ["pinterest.com"] },
};

export function isAllowedProviderHost(platform: string, hostname: string): boolean {
  const rule = PROVIDER_HOST_RULES[platform.trim().toLowerCase()];
  if (!rule) return false;
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!normalized) return false;
  if (rule.exact?.includes(normalized)) return true;
  return Boolean(
    rule.rootOrSubdomain?.some((root) => normalized === root || normalized.endsWith(`.${root}`)),
  );
}

export function validateProviderPostUrl(platform: string, rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const value = rawUrl.trim();
  if (!value || value.length > 2048 || /\s/.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^\/[^?#/\s]/.test(url.pathname) ||
    !isAllowedProviderHost(platform, url.hostname)
  ) {
    return null;
  }
  return value;
}

export function validateManualPublishingResolution(input: {
  platform: string;
  resolution: string;
  evidenceUrl?: string | null;
  explanation?: string | null;
  acknowledged?: boolean;
}): { valid: true; evidenceUrl: string | null; explanation: string } |
   { valid: false; error: string } {
  if (!input.acknowledged) {
    return { valid: false, error: "Confirm you checked the actual social platform before recording the outcome." };
  }
  if (input.resolution !== "published" && input.resolution !== "failed") {
    return { valid: false, error: "Choose published or not published." };
  }
  const explanation = (input.explanation ?? "").trim();
  if (explanation.length < 16 || explanation.length > 1500) {
    return { valid: false, error: "Describe what you checked (16 to 1500 characters)." };
  }
  const value = (input.evidenceUrl ?? "").trim();
  if (input.resolution === "failed") {
    if (value) return { valid: false, error: "Do not provide a post link when confirming it was not published." };
    return { valid: true, explanation, evidenceUrl: null };
  }
  if (!value || value.length > 2048) {
    return { valid: false, error: "Provide the direct link to the published post." };
  }
  const validated = validateProviderPostUrl(input.platform, value);
  if (!validated) {
    return { valid: false, error: "The evidence link must be a direct HTTPS post URL on the selected social platform." };
  }
  return { valid: true, explanation, evidenceUrl: validated };
}
