import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveChromeExecutable(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function resolveMcpBin(): string {
  const localBin = path.resolve(
    __dirname,
    "..",
    "node_modules",
    ".bin",
    "chrome-devtools-mcp"
  );
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  return "chrome-devtools-mcp";
}

class ChromeDevToolsMcpBridge {
  private client: Client | null = null;
  private connectingPromise: Promise<Client> | null = null;
  private currentPageId: number | null = null;

  private async connect(): Promise<Client> {
    const command = resolveMcpBin();
    const executablePath = resolveChromeExecutable();

    const args = [
      "--headless",
      "--isolated",
      "--chromeArg=--no-sandbox",
      "--chromeArg=--disable-dev-shm-usage",
      "--usageStatistics=false",
      "--fileNavigations=false",
      "--no-performance-crux",
      "--screenshotFormat=jpeg",
      "--screenshotQuality=75",
      "--screenshotMaxWidth=1280",
      "--idleTimeout=120s",
      "--blockedUrlPattern=*://localhost:*/*",
      "--blockedUrlPattern=*://127.0.0.1:*/*",
      "--blockedUrlPattern=*://0.0.0.0:*/*",
      "--blockedUrlPattern=*://169.254.169.254/*",
      "--blockedUrlPattern=*://metadata.google.internal/*",
    ];

    if (executablePath) {
      args.push("--executablePath", executablePath);
    }

    const transport = new StdioClientTransport({
      command,
      args,
      env: {
        ...process.env,
        CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: "1",
      },
    });

    const client = new Client({
      name: "claude-devtools-bridge",
      version: "1.0.0",
    });

    transport.onclose = () => {
      if (this.client === client) {
        this.client = null;
        this.currentPageId = null;
      }
    };

    transport.onerror = () => {
      if (this.client === client) {
        this.client = null;
        this.currentPageId = null;
      }
    };

    await client.connect(transport);
    this.client = client;
    return client;
  }

  async getClient(): Promise<Client> {
    if (this.client) return this.client;
    if (!this.connectingPromise) {
      this.connectingPromise = this.connect().finally(() => {
        this.connectingPromise = null;
      });
    }
    return this.connectingPromise;
  }

  private parseSelectedPageId(text: string): number | null {
    const selectedMatch = text.match(/(\d+):\s[^\n]*\[selected\]/);
    if (selectedMatch) return Number(selectedMatch[1]);
    const idFieldMatch = text.match(/(?:page\s*id|pageId)\s*[:=]\s*(\d+)/i);
    if (idFieldMatch) return Number(idFieldMatch[1]);
    const anyMatch = text.match(/(?:^|\n)\s*(\d+):\s/m);
    return anyMatch ? Number(anyMatch[1]) : null;
  }

  async resolvePageId(explicitPageId?: number): Promise<number> {
    if (typeof explicitPageId === "number" && Number.isFinite(explicitPageId)) {
      this.currentPageId = explicitPageId;
      return explicitPageId;
    }
    if (this.currentPageId !== null) {
      return this.currentPageId;
    }
    const pagesRes = await this.callTool("list_pages", {});
    const parsed = this.parseSelectedPageId(pagesRes.text);
    if (parsed !== null) {
      this.currentPageId = parsed;
      return parsed;
    }
    throw new Error(
      "Belum ada halaman browser yang terbuka. Panggil `devtoolsOpenPage` dengan URL terlebih dahulu."
    );
  }

  async openPage(
    url: string,
    width?: number,
    height?: number
  ): Promise<{ pageId: number | null; text: string; isError: boolean }> {
    const res = await this.callTool("new_page", { url });
    const parsed = this.parseSelectedPageId(res.text);
    if (parsed !== null) {
      this.currentPageId = parsed;
    } else {
      const pagesRes = await this.callTool("list_pages", {});
      this.currentPageId = this.parseSelectedPageId(pagesRes.text);
    }

    if (
      this.currentPageId !== null &&
      typeof width === "number" &&
      typeof height === "number" &&
      width > 0 &&
      height > 0
    ) {
      await this.callTool("resize_page", {
        pageId: this.currentPageId,
        width: Math.round(width),
        height: Math.round(height),
      }).catch(() => undefined);
    }

    return {
      pageId: this.currentPageId,
      text: res.text,
      isError: res.isError,
    };
  }

  async callTool(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<{
    text: string;
    images: Array<{ data: string; mimeType: string }>;
    isError: boolean;
  }> {
    let client = await this.getClient();
    let result;
    try {
      result = await client.callTool({ name, arguments: args });
    } catch {
      // Reconnect once in case the idle browser closed
      this.client = null;
      this.currentPageId = null;
      client = await this.getClient();
      result = await client.callTool({ name, arguments: args });
    }

    const content = Array.isArray(result.content) ? result.content : [];
    const textParts: string[] = [];
    const images: Array<{ data: string; mimeType: string }> = [];

    for (const item of content) {
      if (item && typeof item === "object") {
        const block = item as {
          type?: string;
          text?: string;
          data?: string;
          mimeType?: string;
        };
        if (block.type === "text" && typeof block.text === "string") {
          textParts.push(block.text);
        } else if (
          block.type === "image" &&
          typeof block.data === "string" &&
          typeof block.mimeType === "string"
        ) {
          images.push({ data: block.data, mimeType: block.mimeType });
        }
      }
    }

    return {
      text: textParts.join("\n\n").slice(0, 16000),
      images,
      isError: Boolean(result.isError),
    };
  }
}

export const chromeDevToolsMcp = new ChromeDevToolsMcpBridge();
