import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { resolveTaskIdBySlug } from "./agentWorkspace.ts";

const require = createRequire(import.meta.url);

export interface ViewportOverflowElement {
  selector: string;
  tag: string;
  text: string;
  left: number;
  right: number;
  width: number;
  overflowRightPx: number;
  overflowLeftPx: number;
}

export interface ViewportAuditResult {
  name: "desktop" | "mobile";
  width: number;
  height: number;
  title: string;
  documentScrollWidth: number;
  viewportWidth: number;
  hasHorizontalOverflow: boolean;
  horizontalOverflowPx: number;
  overflowingElements: ViewportOverflowElement[];
  clippedElementsCount: number;
  smallTouchTargetsCount: number;
  brokenImages: string[];
  consoleErrors: string[];
  failedRequests: string[];
  passed: boolean;
  issues: string[];
  screenshotDataUrl?: string;
}

export interface MultiViewportInspectionResult {
  ok: boolean;
  inspectedUrl: string;
  displayUrl: string;
  isWorkspacePreview: boolean;
  passed: boolean;
  summary: string;
  viewports: ViewportAuditResult[];
  screenshotDataUrl?: string;
}

function resolveChromiumPath(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
    "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

interface PlaywrightModule {
  chromium: {
    launch: (opts: Record<string, unknown>) => Promise<{
      newContext: (ctxOpts?: Record<string, unknown>) => Promise<{
        newPage: () => Promise<{
          on: (event: string, cb: (...args: unknown[]) => void) => void;
          goto: (url: string, opts?: Record<string, unknown>) => Promise<unknown>;
          waitForTimeout: (ms: number) => Promise<void>;
          evaluate: <T>(fn: () => T) => Promise<T>;
          screenshot: (opts?: Record<string, unknown>) => Promise<Buffer>;
        }>;
        close: () => Promise<void>;
      }>;
      close: () => Promise<void>;
    }>;
  };
}

function loadPlaywrightCore(): PlaywrightModule {
  const paths = [
    process.cwd(),
    path.resolve(process.cwd(), "node_modules"),
    "/usr/local/share/bun-global/node_modules",
    "/usr/local/lib/node_modules",
  ];
  const resolved = require.resolve("playwright-core", { paths });
  return require(resolved) as PlaywrightModule;
}

export async function resolveInspectionTargetUrl(params: {
  rawUrl?: string;
  taskId?: string;
  localPort: number;
  validatePublicUrl: (url: string) => Promise<URL>;
}): Promise<{
  internalFetchUrl: string;
  displayUrl: string;
  isWorkspacePreview: boolean;
}> {
  const trimmed = (params.rawUrl || "").trim();
  const baseLocal = `http://127.0.0.1:${params.localPort}`;

  if (!trimmed) {
    if (params.taskId) {
      return {
        internalFetchUrl: `${baseLocal}/preview/${encodeURIComponent(params.taskId)}/`,
        displayUrl: `/preview/${encodeURIComponent(params.taskId)}/`,
        isWorkspacePreview: true,
      };
    }
    throw new Error("URL halaman yang ingin diperiksa wajib diberikan.");
  }

  // Handle relative local preview paths `/p/<slug>/...` or `/preview/<taskId>/...`
  if (trimmed.startsWith("/")) {
    const pMatch = trimmed.match(/^\/p\/([a-z0-9_-]{8,64})(?:\/(.*))?$/i);
    if (pMatch) {
      const resolvedTask = resolveTaskIdBySlug(pMatch[1]);
      if (!resolvedTask) {
        throw new Error("Tautan pratinjau proyek tidak ditemukan.");
      }
      const rest = pMatch[2] || "";
      return {
        internalFetchUrl: `${baseLocal}/preview/${encodeURIComponent(resolvedTask)}/${rest}`,
        displayUrl: trimmed,
        isWorkspacePreview: true,
      };
    }
    const prevMatch = trimmed.match(/^\/preview\/([^/?#]+)(?:\/(.*))?$/i);
    if (prevMatch) {
      const rest = prevMatch[2] || "";
      return {
        internalFetchUrl: `${baseLocal}/preview/${encodeURIComponent(decodeURIComponent(prevMatch[1]))}/${rest}`,
        displayUrl: trimmed,
        isWorkspacePreview: true,
      };
    }
    throw new Error("Path lokal tidak valid untuk inspeksi browser.");
  }

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error("Format URL tidak valid.");
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname || "/";
  const search = parsed.search || "";

  // Map optional configured preview host `<host>/<slug>/...` or `/p/<slug>/...` safely to local preview handler
  const configuredPreviewHost = (process.env.PROJECT_PREVIEW_HOST || "").toLowerCase();
  if (configuredPreviewHost && host === configuredPreviewHost) {
    const parts = pathname.replace(/^\/+/, "").split("/");
    const slug = (parts[0] || "").toLowerCase();
    const resolvedTask = resolveTaskIdBySlug(slug);
    if (!resolvedTask) {
      throw new Error(`Proyek pratinjau '${slug}' tidak ditemukan di ruang kerja.`);
    }
    const rest = parts.slice(1).join("/");
    return {
      internalFetchUrl: `${baseLocal}/preview/${encodeURIComponent(resolvedTask)}/${rest}${search}`,
      displayUrl: parsed.toString(),
      isWorkspacePreview: true,
    };
  }

  const pPathMatch = pathname.match(/^\/p\/([a-z0-9_-]{8,64})(?:\/(.*))?$/i);
  if (pPathMatch && (host === "clintai.biz.id" || host === "www.clintai.biz.id" || host === "localhost" || host === "127.0.0.1")) {
    const resolvedTask = resolveTaskIdBySlug(pPathMatch[1]);
    if (!resolvedTask) {
      throw new Error("Proyek pratinjau tidak ditemukan.");
    }
    const rest = pPathMatch[2] || "";
    return {
      internalFetchUrl: `${baseLocal}/preview/${encodeURIComponent(resolvedTask)}/${rest}${search}`,
      displayUrl: parsed.toString(),
      isWorkspacePreview: true,
    };
  }

  const prevPathMatch = pathname.match(/^\/preview\/([^/?#]+)(?:\/(.*))?$/i);
  if (prevPathMatch && (host === "localhost" || host === "127.0.0.1")) {
    const rest = prevPathMatch[2] || "";
    return {
      internalFetchUrl: `${baseLocal}/preview/${encodeURIComponent(decodeURIComponent(prevPathMatch[1]))}/${rest}${search}`,
      displayUrl: parsed.toString(),
      isWorkspacePreview: true,
    };
  }

  // Validate arbitrary URL against public SSRF rules
  const safePublic = await params.validatePublicUrl(trimmed);
  return {
    internalFetchUrl: safePublic.toString(),
    displayUrl: safePublic.toString(),
    isWorkspacePreview: false,
  };
}

export async function inspectBrowserViewports(params: {
  rawUrl?: string;
  taskId?: string;
  viewport?: "both" | "desktop" | "mobile";
  localPort: number;
  validatePublicUrl: (url: string) => Promise<URL>;
}): Promise<MultiViewportInspectionResult> {
  const target = await resolveInspectionTargetUrl({
    rawUrl: params.rawUrl,
    taskId: params.taskId,
    localPort: params.localPort,
    validatePublicUrl: params.validatePublicUrl,
  });

  const pw = loadPlaywrightCore();
  const executablePath = resolveChromiumPath();
  const browser = await pw.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });

  const requested = params.viewport || "both";
  const presets: Array<{ name: "desktop" | "mobile"; width: number; height: number; isMobile: boolean }> =
    requested === "desktop"
      ? [{ name: "desktop", width: 1440, height: 900, isMobile: false }]
      : requested === "mobile"
        ? [{ name: "mobile", width: 375, height: 812, isMobile: true }]
        : [
            { name: "desktop", width: 1440, height: 900, isMobile: false },
            { name: "mobile", width: 375, height: 812, isMobile: true },
          ];

  const viewports: ViewportAuditResult[] = [];

  try {
    for (const preset of presets) {
      const context = await browser.newContext({
        viewport: { width: preset.width, height: preset.height },
        isMobile: preset.isMobile,
        hasTouch: preset.isMobile,
        deviceScaleFactor: preset.isMobile ? 2 : 1,
      });

      const consoleErrors: string[] = [];
      const failedRequests: string[] = [];

      try {
        const page = await context.newPage();
        page.on("console", (msg: unknown) => {
          const rec = msg as { type?: () => string; text?: () => string };
          if (rec.type?.() === "error") {
            const txt = rec.text?.() || "";
            if (txt && consoleErrors.length < 15) {
              consoleErrors.push(txt.slice(0, 220));
            }
          }
        });
        page.on("pageerror", (err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg && consoleErrors.length < 15) {
            consoleErrors.push(`PageError: ${msg.slice(0, 220)}`);
          }
        });
        page.on("response", (resp: unknown) => {
          const r = resp as { status?: () => number; url?: () => string };
          const status = r.status?.() ?? 200;
          const url = r.url?.() ?? "";
          if (status >= 400 && !url.endsWith("/favicon.ico") && failedRequests.length < 15) {
            failedRequests.push(`${status} ${url.slice(0, 140)}`);
          }
        });

        await page.goto(target.internalFetchUrl, {
          waitUntil: "domcontentloaded",
          timeout: 20000,
        });
        await page.waitForTimeout(700);

        const metrics = await page.evaluate(() => {
          const vw = window.innerWidth;
          const docEl = document.documentElement;
          const bodyEl = document.body;
          const scrollWidth = Math.max(
            docEl ? docEl.scrollWidth : 0,
            bodyEl ? bodyEl.scrollWidth : 0
          );

          const isScrollableAncestor = (el: Element): boolean => {
            let cur = el.parentElement;
            while (cur && cur !== document.body && cur !== document.documentElement) {
              const st = window.getComputedStyle(cur);
              const ox = st.overflowX;
              if ((ox === "auto" || ox === "scroll") && cur.scrollWidth > cur.clientWidth + 2) {
                return true;
              }
              cur = cur.parentElement;
            }
            return false;
          };

          const buildSelector = (el: Element): string => {
            const tag = el.tagName.toLowerCase();
            const id = el.id ? `#${el.id}` : "";
            const cls =
              typeof el.className === "string" && el.className.trim()
                ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
                : "";
            return `${tag}${id}${cls}`.slice(0, 80);
          };

          const overflowing: Array<{
            selector: string;
            tag: string;
            text: string;
            left: number;
            right: number;
            width: number;
            overflowRightPx: number;
            overflowLeftPx: number;
          }> = [];

          let clippedCount = 0;
          let smallTargets = 0;

          const allEls = Array.from(document.querySelectorAll("*"));
          for (const el of allEls) {
            const tag = el.tagName.toLowerCase();
            if (["html", "head", "script", "style", "meta", "link", "br", "svg", "path"].includes(tag)) {
              continue;
            }
            const style = window.getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
              continue;
            }
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) continue;

            const overRight = Math.round(rect.right - vw);
            const overLeft = Math.round(-rect.left);
            if ((overRight > 2 || overLeft > 2) && !isScrollableAncestor(el)) {
              // Prefer deepest meaningful elements or containers causing overflow
              overflowing.push({
                selector: buildSelector(el),
                tag,
                text: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 50),
                left: Math.round(rect.left),
                right: Math.round(rect.right),
                width: Math.round(rect.width),
                overflowRightPx: Math.max(0, overRight),
                overflowLeftPx: Math.max(0, overLeft),
              });
            }

            if (
              style.overflowX === "hidden" &&
              el.clientWidth > 0 &&
              el.scrollWidth > el.clientWidth + 6 &&
              el.children.length > 0
            ) {
              clippedCount++;
            }

            if (
              vw <= 480 &&
              (tag === "button" || tag === "a" || tag === "input" || el.getAttribute("role") === "button") &&
              rect.width > 4 &&
              rect.height > 4 &&
              (rect.height < 34 || rect.width < 34)
            ) {
              smallTargets++;
            }
          }

          const brokenImages = Array.from(document.querySelectorAll("img"))
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.getAttribute("src") || "(tanpa src)")
            .slice(0, 10);

          // Deduplicate overflowing elements by selector and sort largest overflow first
          const uniqueOverflow: typeof overflowing = [];
          const seenSelectors = new Set<string>();
          overflowing.sort(
            (a, b) =>
              Math.max(b.overflowRightPx, b.overflowLeftPx) -
              Math.max(a.overflowRightPx, a.overflowLeftPx)
          );
          for (const item of overflowing) {
            const key = `${item.selector}:${item.overflowRightPx}:${item.overflowLeftPx}`;
            if (seenSelectors.has(key)) continue;
            seenSelectors.add(key);
            uniqueOverflow.push(item);
            if (uniqueOverflow.length >= 12) break;
          }

          return {
            title: document.title || "",
            documentScrollWidth: Math.round(scrollWidth),
            viewportWidth: vw,
            overflowingElements: uniqueOverflow,
            clippedElementsCount: clippedCount,
            smallTouchTargetsCount: smallTargets,
            brokenImages,
          };
        });

        const shotBuf = await page.screenshot({
          type: "jpeg",
          quality: 70,
          fullPage: false,
        });
        const screenshotDataUrl = `data:image/jpeg;base64,${shotBuf.toString("base64")}`;

        const horizontalOverflowPx = Math.max(
          0,
          metrics.documentScrollWidth - metrics.viewportWidth
        );
        const hasHorizontalOverflow = horizontalOverflowPx > 2;

        const issues: string[] = [];
        if (hasHorizontalOverflow) {
          const topOffenders = metrics.overflowingElements
            .slice(0, 4)
            .map(
              (o) =>
                `${o.selector}${o.text ? ` ("${o.text}")` : ""} keluar ${Math.max(o.overflowRightPx, o.overflowLeftPx)}px`
            )
            .join("; ");
          issues.push(
            `${preset.name === "mobile" ? "Mobile" : "Desktop"} (${preset.width}px): horizontal overflow sebesar ${horizontalOverflowPx}px${
              topOffenders ? ` — komponen melampaui layar: ${topOffenders}` : ""
            }`
          );
        } else if (metrics.overflowingElements.length > 0) {
          const first = metrics.overflowingElements[0];
          issues.push(
            `${preset.name === "mobile" ? "Mobile" : "Desktop"} (${preset.width}px): elemen ${first.selector} melewati batas viewport (${Math.max(first.overflowRightPx, first.overflowLeftPx)}px)`
          );
        }

        if (metrics.brokenImages.length > 0) {
          issues.push(`Gambar gagal dimuat (${metrics.brokenImages.length}): ${metrics.brokenImages.join(", ")}`);
        }
        if (consoleErrors.length > 0) {
          issues.push(`Error konsol/runtime (${consoleErrors.length}): ${consoleErrors[0]}`);
        }
        if (failedRequests.length > 0) {
          issues.push(`Permintaan HTTP gagal (${failedRequests.length}): ${failedRequests[0]}`);
        }

        viewports.push({
          name: preset.name,
          width: preset.width,
          height: preset.height,
          title: metrics.title,
          documentScrollWidth: metrics.documentScrollWidth,
          viewportWidth: metrics.viewportWidth,
          hasHorizontalOverflow,
          horizontalOverflowPx,
          overflowingElements: metrics.overflowingElements,
          clippedElementsCount: metrics.clippedElementsCount,
          smallTouchTargetsCount: metrics.smallTouchTargetsCount,
          brokenImages: metrics.brokenImages,
          consoleErrors,
          failedRequests,
          passed: issues.length === 0,
          issues,
          screenshotDataUrl,
        });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const allPassed = viewports.every((v) => v.passed);
  const allIssues = viewports.flatMap((v) => v.issues);
  const mobileShot = viewports.find((v) => v.name === "mobile")?.screenshotDataUrl;
  const desktopShot = viewports.find((v) => v.name === "desktop")?.screenshotDataUrl;

  return {
    ok: true,
    inspectedUrl: target.internalFetchUrl,
    displayUrl: target.displayUrl,
    isWorkspacePreview: target.isWorkspacePreview,
    passed: allPassed,
    summary: allPassed
      ? `Pemeriksaan browser (${viewports.map((v) => `${v.name} ${v.width}px`).join(" & ")}) lulus tanpa overflow layar maupun error konsol.`
      : `Ditemukan ${allIssues.length} masalah tampilan/runtime: ${allIssues.join(" | ")}`,
    viewports,
    screenshotDataUrl: mobileShot || desktopShot,
  };
}
