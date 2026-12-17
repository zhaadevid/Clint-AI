export const DEFAULT_APP_URL = "https://clintai.biz.id";
export const DEFAULT_PREVIEW_URL = "https://em.clintai.biz.id";
export const DEFAULT_PREVIEW_HOST = "em.clintai.biz.id";

const SLUG_RE = /^[a-z0-9_-]{8,64}$/i;

export function isSafeHttpUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isCrossOriginUrl(raw: string): boolean {
  if (typeof window === "undefined") return isSafeHttpUrl(raw);
  try {
    const parsed = new URL(raw, window.location.origin);
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}

function extractSlugFromPath(rawPath: string | undefined | null): string | null {
  if (!rawPath || typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      pathname = parsed.pathname;
    } catch {
      return null;
    }
  }

  const withoutQuery = pathname.split(/[?#]/, 1)[0];
  const segments = withoutQuery.replace(/^\/+/, "").split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const candidate = segments[0].toLowerCase() === "p" ? segments[1] : segments[0];
  if (candidate && SLUG_RE.test(candidate)) {
    return candidate.toLowerCase();
  }
  return null;
}

function isDedicatedClintDomainHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "clintai.biz.id" || host.endsWith(".clintai.biz.id");
}

export function buildProjectLiveUrl(slug: string, entryPath = ""): string {
  const cleanSlug = encodeURIComponent(slug.trim().toLowerCase());
  const cleanRel = entryPath.replace(/\\/g, "/").replace(/^\/+/, "").trim();
  const basePrefix = isDedicatedClintDomainHost()
    ? `${DEFAULT_PREVIEW_URL}/${cleanSlug}`
    : `/p/${cleanSlug}`;

  if (!cleanRel || cleanRel.toLowerCase() === "index.html") {
    return `${basePrefix}/`;
  }
  const encodedRel = cleanRel
    .split("/")
    .filter(Boolean)
    .map(encodeURIComponent)
    .join("/");
  return `${basePrefix}/${encodedRel}`;
}

export function resolveProjectLiveUrl(params: {
  projectUrl?: string | null;
  previewPath?: string | null;
  projectSlug?: string | null;
  entryPath?: string | null;
}): string | null {
  const entry = (params.entryPath || "").trim();
  const explicitSlug = (params.projectSlug || "").trim();
  if (explicitSlug && SLUG_RE.test(explicitSlug)) {
    return buildProjectLiveUrl(explicitSlug, entry);
  }

  if (params.projectUrl && isSafeHttpUrl(params.projectUrl)) {
    try {
      const parsed = new URL(params.projectUrl.trim());
      const host = parsed.hostname.toLowerCase();
      if (host === DEFAULT_PREVIEW_HOST || host.endsWith(".clintai.biz.id")) {
        const slug = extractSlugFromPath(parsed.pathname);
        if (slug) return buildProjectLiveUrl(slug, entry);
      }
      const normalized = params.projectUrl.trim();
      if (!entry || entry.toLowerCase() === "index.html") {
        return normalized.endsWith("/") ? normalized : `${normalized}/`;
      }
      const base = normalized.endsWith("/") ? normalized : `${normalized}/`;
      const encodedRel = entry
        .replace(/\\/g, "/")
        .replace(/^\/+/, "")
        .split("/")
        .filter(Boolean)
        .map(encodeURIComponent)
        .join("/");
      return `${base}${encodedRel}`;
    } catch {
      // Fall through to slug extraction
    }
  }

  const slugFromPreview =
    extractSlugFromPath(params.previewPath) || extractSlugFromPath(params.projectUrl);
  if (slugFromPreview) {
    return buildProjectLiveUrl(slugFromPreview, entry);
  }

  return null;
}
