import fs from "fs";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { fileURLToPath } from "url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DROIDLAB_ROOT = path.resolve(__dirname, "droidlab");
const DROIDLAB_MCP_ENTRY = path.join(DROIDLAB_ROOT, "mcp", "server.mcp.mjs");

async function commandExists(bin: string): Promise<boolean> {
  try {
    await execFileAsync("which", [bin], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function findAndroidSdkRoot(): string | null {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), "Android", "Sdk"),
    path.join(os.homedir(), "Library", "Android", "sdk"),
    "/opt/android-sdk",
    "/usr/lib/android-sdk",
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

export interface MobileEnvDiagnostics {
  droidLabServerPresent: boolean;
  androidSdkRoot: string | null;
  hasAdb: boolean;
  hasEmulator: boolean;
  hasFlutter: boolean;
  hasDart: boolean;
  hasScrcpy: boolean;
  hasJava: boolean;
  readyForEmulatorBoot: boolean;
}

export async function getMobileEnvDiagnostics(): Promise<MobileEnvDiagnostics> {
  const sdkRoot = findAndroidSdkRoot();
  const [hasAdbPath, hasEmulatorPath, hasFlutter, hasDart, hasScrcpy, hasJava] =
    await Promise.all([
      commandExists("adb"),
      commandExists("emulator"),
      commandExists("flutter"),
      commandExists("dart"),
      commandExists("scrcpy"),
      commandExists("java"),
    ]);

  const hasAdb =
    hasAdbPath ||
    Boolean(sdkRoot && fs.existsSync(path.join(sdkRoot, "platform-tools", "adb")));
  const hasEmulator =
    hasEmulatorPath ||
    Boolean(sdkRoot && fs.existsSync(path.join(sdkRoot, "emulator", "emulator")));

  return {
    droidLabServerPresent: fs.existsSync(DROIDLAB_MCP_ENTRY),
    androidSdkRoot: sdkRoot,
    hasAdb,
    hasEmulator,
    hasFlutter,
    hasDart,
    hasScrcpy,
    hasJava,
    readyForEmulatorBoot: Boolean(sdkRoot && hasAdb && hasEmulator),
  };
}

class DroidLabMcpBridge {
  private client: Client | null = null;
  private connectingPromise: Promise<Client> | null = null;

  private async connect(): Promise<Client> {
    if (!fs.existsSync(DROIDLAB_MCP_ENTRY)) {
      throw new Error("Server DroidLab tidak ditemukan di server/droidlab/mcp/server.mcp.mjs.");
    }

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [DROIDLAB_MCP_ENTRY],
      env: {
        ...process.env,
        BRIDGE_PORT: process.env.BRIDGE_PORT || "8090",
      },
    });

    const client = new Client({
      name: "clint-droidlab-bridge",
      version: "1.0.0",
    });

    transport.onclose = () => {
      if (this.client === client) {
        this.client = null;
      }
    };

    transport.onerror = () => {
      if (this.client === client) {
        this.client = null;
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

  async callTool(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<{
    text: string;
    images: Array<{ data: string; mimeType: string }>;
    isError: boolean;
    diagnostics?: MobileEnvDiagnostics;
  }> {
    const diagnostics = await getMobileEnvDiagnostics();

    if (name === "env_status") {
      try {
        const client = await this.getClient();
        const result = await client.callTool({ name, arguments: args });
        const extracted = this.extractContent(result);
        return {
          ...extracted,
          diagnostics,
        };
      } catch (err) {
        return {
          text: JSON.stringify(
            {
              ok: false,
              diagnostics,
              note:
                err instanceof Error ? err.message : "Gagal terhubung ke bridge emulator Android.",
            },
            null,
            2
          ),
          images: [],
          isError: false,
          diagnostics,
        };
      }
    }

    if (
      !diagnostics.readyForEmulatorBoot &&
      [
        "env_start",
        "screenshot",
        "ui_dump",
        "wait_for",
        "tap",
        "swipe",
        "scroll",
        "key",
        "text",
        "install_apk",
        "open_app",
        "close_app",
        "app_list",
        "logcat",
        "device_state",
        "shell",
      ].includes(name)
    ) {
      return {
        text: JSON.stringify(
          {
            ok: false,
            error:
              "Android SDK / binary emulator / ADB tidak tersedia pada mesin kontainer saat ini.",
            diagnostics,
            recommendation:
              "Kode Flutter/Dart tetap dapat dibuat lengkap dan diuji strukturnya di workspace, sedangkan eksekusi APK pada emulator memerlukan host dengan Android SDK & ADB.",
          },
          null,
          2
        ),
        images: [],
        isError: true,
        diagnostics,
      };
    }

    let client = await this.getClient();
    let result;
    try {
      result = await client.callTool({ name, arguments: args });
    } catch {
      this.client = null;
      client = await this.getClient();
      result = await client.callTool({ name, arguments: args });
    }

    return {
      ...this.extractContent(result),
      diagnostics,
    };
  }

  private extractContent(result: Awaited<ReturnType<Client["callTool"]>>): {
    text: string;
    images: Array<{ data: string; mimeType: string }>;
    isError: boolean;
  } {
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

export const droidLabMcp = new DroidLabMcpBridge();
