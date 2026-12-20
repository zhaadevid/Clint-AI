import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import {
  getOAuthRedirectUri,
  type PluginId,
  type StoredPluginToken,
} from "./oauthHelpers.ts";

export type PluginCategory = "@Productify" | "@Developer Tools";

export interface McpToolDescriptor {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
}

export interface PluginCatalogItem {
  id: PluginId;
  name: string;
  mention: string;
  searchAliases: string[];
  category: PluginCategory;
  description: string;
  authType: "google-workspace" | "oauth3p";
  tokenHint: string;
  tokenDocsUrl: string;
  tools: McpToolDescriptor[];
}

export interface PublicPluginStatus extends PluginCatalogItem {
  oauthConfigured: boolean;
  connected: boolean;
  accountLabel?: string;
  workspaceName?: string;
  authMethod?: "oauth" | "token";
  connectedAt?: string;
}

export interface McpConfirmationPayload {
  id: string;
  pluginId: PluginId;
  pluginName: string;
  toolName: string;
  title: string;
  description: string;
  args: Record<string, unknown>;
}

export const PLUGIN_CATALOG: PluginCatalogItem[] = [
  {
    id: "google-drive",
    name: "Google Drive",
    mention: "@google-drive",
    searchAliases: ["google drive", "drive", "gdrive", "productify"],
    category: "@Productify",
    description:
      "Cari, baca, buat, dan kelola dokumen atau folder langsung di akun Google Drive Anda melalui MCP.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "gdrive_list_files",
        title: "Daftar File Google Drive",
        description: "Mencari dan melihat daftar file atau folder di Google Drive.",
        readOnly: true,
      },
      {
        name: "gdrive_read_file",
        title: "Baca Konten Google Drive",
        description: "Membaca isi teks Google Docs atau file teks di Google Drive.",
        readOnly: true,
      },
      {
        name: "gdrive_create_file",
        title: "Buat File Google Drive",
        description: "Membuat dokumen atau file baru di Google Drive.",
        readOnly: false,
      },
      {
        name: "gdrive_delete_file",
        title: "Pindahkan File ke Sampah",
        description: "Memindahkan file Google Drive ke sampah.",
        readOnly: false,
      },
    ],
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    mention: "@google-calendar",
    searchAliases: [
      "google calendar",
      "google calender",
      "calendar",
      "calender",
      "gcal",
      "productify",
    ],
    category: "@Productify",
    description:
      "Periksa jadwal rapat, agenda harian, serta buat atau perbarui acara Google Calendar langsung dari chat.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "gcal_list_events",
        title: "Daftar Agenda Kalender",
        description: "Melihat jadwal dan acara mendatang di Google Calendar.",
        readOnly: true,
      },
      {
        name: "gcal_create_event",
        title: "Buat Acara Kalender",
        description: "Menambahkan acara baru ke Google Calendar.",
        readOnly: false,
      },
      {
        name: "gcal_update_event",
        title: "Ubah Acara Kalender",
        description: "Memperbarui detail atau waktu acara Google Calendar.",
        readOnly: false,
      },
      {
        name: "gcal_delete_event",
        title: "Hapus Acara Kalender",
        description: "Menghapus acara dari Google Calendar.",
        readOnly: false,
      },
    ],
  },
  {
    id: "gmail",
    name: "Gmail",
    mention: "@gmail",
    searchAliases: ["gmail", "email", "mail", "productify"],
    category: "@Productify",
    description:
      "Cari, baca, kirim, dan kelola pesan email langsung di akun Gmail Anda melalui Google Workspace.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "gmail_list_messages",
        title: "Daftar Pesan Gmail",
        description: "Mencari dan melihat daftar pesan email di Gmail.",
        readOnly: true,
      },
      {
        name: "gmail_read_message",
        title: "Baca Konten Email",
        description: "Membaca isi pesan email tertentu di Gmail.",
        readOnly: true,
      },
      {
        name: "gmail_send_message",
        title: "Kirim Email",
        description: "Mengirim email baru melalui Gmail.",
        readOnly: false,
      },
      {
        name: "gmail_trash_message",
        title: "Pindahkan Email ke Sampah",
        description: "Memindahkan email ke sampah Gmail.",
        readOnly: false,
      },
    ],
  },
  {
    id: "google-docs",
    name: "Google Docs",
    mention: "@google-docs",
    searchAliases: ["google docs", "docs", "gdocs", "dokumen", "document", "productify"],
    category: "@Productify",
    description:
      "Baca isi dokumen, buat Google Docs baru, dan tambahkan teks langsung melalui akun Google Workspace Anda.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "docs_get_document",
        title: "Baca Google Docs",
        description: "Membaca judul dan isi teks dari dokumen Google Docs berdasarkan documentId.",
        readOnly: true,
      },
      {
        name: "docs_create_document",
        title: "Buat Google Docs Baru",
        description: "Membuat dokumen Google Docs baru dengan judul tertentu.",
        readOnly: false,
      },
      {
        name: "docs_append_text",
        title: "Tambahkan Teks ke Google Docs",
        description: "Menambahkan teks baru ke dalam dokumen Google Docs.",
        readOnly: false,
      },
    ],
  },
  {
    id: "google-sheets",
    name: "Google Sheets",
    mention: "@google-sheets",
    searchAliases: ["google sheets", "sheets", "gsheets", "spreadsheet", "excel", "tabel", "productify"],
    category: "@Productify",
    description:
      "Baca sel spreadsheet, buat Google Sheets baru, dan tambahkan baris data secara langsung.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "sheets_read_values",
        title: "Baca Data Google Sheets",
        description: "Membaca nilai sel dari rentang spreadsheet Google Sheets.",
        readOnly: true,
      },
      {
        name: "sheets_create_spreadsheet",
        title: "Buat Google Sheets Baru",
        description: "Membuat file spreadsheet Google Sheets baru.",
        readOnly: false,
      },
      {
        name: "sheets_append_values",
        title: "Tambahkan Baris Google Sheets",
        description: "Menambahkan baris data baru ke spreadsheet Google Sheets.",
        readOnly: false,
      },
    ],
  },
  {
    id: "google-forms",
    name: "Google Form",
    mention: "@google-forms",
    searchAliases: ["google form", "google forms", "forms", "form", "formulir", "kuesioner", "productify"],
    category: "@Productify",
    description:
      "Buat formulir Google Forms, baca struktur pertanyaan, dan lihat ringkasan respons masuk.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "forms_get_form",
        title: "Baca Struktur Google Form",
        description: "Mengambil judul, deskripsi, dan daftar pertanyaan Google Form.",
        readOnly: true,
      },
      {
        name: "forms_list_responses",
        title: "Lihat Respons Google Form",
        description: "Membaca daftar jawaban yang masuk ke Google Form.",
        readOnly: true,
      },
      {
        name: "forms_create_form",
        title: "Buat Google Form Baru",
        description: "Membuat formulir Google Form baru dengan judul tertentu.",
        readOnly: false,
      },
    ],
  },
  {
    id: "google-meet",
    name: "Google Meet",
    mention: "@google-meet",
    searchAliases: ["google meet", "meet", "gmeet", "meeting", "rapat", "video call", "productify"],
    category: "@Productify",
    description:
      "Buat ruang rapat Google Meet baru beserta tautan bergabung dan periksa detail ruang rapat.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Workspace Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "meet_create_space",
        title: "Buat Ruang Google Meet",
        description: "Membuat tautan ruang rapat Google Meet baru.",
        readOnly: false,
      },
      {
        name: "meet_get_space",
        title: "Detail Ruang Google Meet",
        description: "Mengambil detail dan kode tautan ruang Google Meet.",
        readOnly: true,
      },
    ],
  },
  {
    id: "youtube",
    name: "YouTube",
    mention: "@youtube",
    searchAliases: ["youtube", "yt", "video", "channel", "productify"],
    category: "@Productify",
    description:
      "Cari video YouTube, periksa channel yang terhubung, dan ambil informasi publik video melalui YouTube Data API.",
    authType: "google-workspace",
    tokenHint: "Terhubung langsung melalui akun Google Anda (https://clintai.biz.id).",
    tokenDocsUrl: "https://myaccount.google.com/permissions",
    tools: [
      {
        name: "youtube_search_videos",
        title: "Cari Video YouTube",
        description: "Mencari video atau channel YouTube berdasarkan kata kunci.",
        readOnly: true,
      },
      {
        name: "youtube_get_channel",
        title: "Info Channel YouTube",
        description: "Melihat ringkasan statistik dan info channel YouTube milik akun Anda.",
        readOnly: true,
      },
    ],
  },
  {
    id: "google-maps",
    name: "Google Maps",
    mention: "@google-maps",
    searchAliases: ["google maps", "maps", "peta", "lokasi", "rute", "alamat", "productify"],
    category: "@Productify",
    description:
      "Cari tempat, ubah alamat menjadi koordinat (geocoding), dan susun tautan rute Google Maps.",
    authType: "oauth3p",
    tokenHint: "Masukkan Google Maps API Key (dengan izin Geocoding & Places API) dari Google Cloud Console.",
    tokenDocsUrl: "https://console.cloud.google.com/google/maps-apis/credentials",
    tools: [
      {
        name: "maps_search_places",
        title: "Cari Lokasi Google Maps",
        description: "Mencari tempat, alamat, atau lokasi menggunakan Google Maps.",
        readOnly: true,
      },
      {
        name: "maps_geocode_address",
        title: "Koordinat Alamat (Geocoding)",
        description: "Mengubah teks alamat menjadi koordinat latitude dan longitude.",
        readOnly: true,
      },
      {
        name: "maps_directions",
        title: "Rute Perjalanan Google Maps",
        description: "Menghasilkan tautan rute Google Maps antara titik asal dan tujuan.",
        readOnly: true,
      },
    ],
  },
  {
    id: "supabase",
    name: "Supabase",
    mention: "@supabase",
    searchAliases: ["supabase", "suapabase", "database", "postgres", "developer tools"],
    category: "@Developer Tools",
    description:
      "Inspeksi proyek Supabase, periksa skema database PostgreSQL, dan jalankan kueri SQL.",
    authType: "oauth3p",
    tokenHint: "Masukkan Supabase Personal Access Token (sbp_...) dari dashboard akun Supabase.",
    tokenDocsUrl: "https://supabase.com/dashboard/account/tokens",
    tools: [
      {
        name: "supabase_list_projects",
        title: "Daftar Proyek Supabase",
        description: "Melihat semua proyek Supabase beserta region dan statusnya.",
        readOnly: true,
      },
      {
        name: "supabase_get_project",
        title: "Detail Proyek Supabase",
        description: "Mengambil detail konfigurasi proyek Supabase berdasarkan project ref.",
        readOnly: true,
      },
      {
        name: "supabase_run_sql",
        title: "Jalankan Kueri SQL Supabase",
        description: "Menjalankan kueri SQL pada database proyek Supabase.",
        readOnly: false,
      },
    ],
  },
  {
    id: "vercel",
    name: "Vercel",
    mention: "@vercel",
    searchAliases: ["vercel", "deploy", "hosting", "developer tools"],
    category: "@Developer Tools",
    description:
      "Pantau proyek frontend, domain, dan status deployment terbaru langsung dari akun Vercel Anda.",
    authType: "oauth3p",
    tokenHint: "Masukkan Vercel Access Token dari Account Settings > Tokens.",
    tokenDocsUrl: "https://vercel.com/account/tokens",
    tools: [
      {
        name: "vercel_list_projects",
        title: "Daftar Proyek Vercel",
        description: "Melihat proyek, framework, dan domain pada akun Vercel.",
        readOnly: true,
      },
      {
        name: "vercel_list_deployments",
        title: "Daftar Deployment Vercel",
        description: "Melihat status build dan URL deployment terbaru di Vercel.",
        readOnly: true,
      },
    ],
  },
];

export const PLUGIN_BY_ID = new Map<PluginId, PluginCatalogItem>(
  PLUGIN_CATALOG.map((item) => [item.id, item])
);

const TOOL_TO_PLUGIN = new Map<string, { plugin: PluginCatalogItem; tool: McpToolDescriptor }>();
for (const plugin of PLUGIN_CATALOG) {
  for (const tool of plugin.tools) {
    TOOL_TO_PLUGIN.set(tool.name, { plugin, tool });
  }
}

export function isValidPluginId(value: string): value is PluginId {
  return PLUGIN_BY_ID.has(value as PluginId);
}

interface ThirdPartyOAuthEnvConfig {
  clientId?: string;
  clientSecret?: string;
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  usePkce?: boolean;
  extraParams?: Record<string, string>;
}

function getThirdPartyOAuthConfig(pluginId: PluginId): ThirdPartyOAuthEnvConfig | null {
  switch (pluginId) {
    case "supabase":
      return {
        clientId: process.env.SUPABASE_CLIENT_ID?.trim(),
        clientSecret: process.env.SUPABASE_CLIENT_SECRET?.trim(),
        authUrl: "https://api.supabase.com/v1/oauth/authorize",
        tokenUrl: "https://api.supabase.com/v1/oauth/token",
        scopes: [],
        usePkce: true,
      };
    case "vercel":
      return {
        clientId: process.env.VERCEL_CLIENT_ID?.trim(),
        clientSecret: process.env.VERCEL_CLIENT_SECRET?.trim(),
        authUrl: "https://vercel.com/oauth/authorize",
        tokenUrl: "https://api.vercel.com/login/oauth/token",
        scopes: [],
        usePkce: true,
      };
    default:
      return null;
  }
}

export function isThirdPartyOAuthConfigured(pluginId: PluginId): boolean {
  const plugin = PLUGIN_BY_ID.get(pluginId);
  if (!plugin) return false;
  if (plugin.authType === "google-workspace") return true;
  const cfg = getThirdPartyOAuthConfig(pluginId);
  return Boolean(cfg?.clientId && cfg?.clientSecret);
}

export function shouldUsePkceForPlugin(pluginId: PluginId): boolean {
  return Boolean(getThirdPartyOAuthConfig(pluginId)?.usePkce);
}

export function buildThirdPartyOAuthUrl(
  pluginId: PluginId,
  state: string,
  codeChallenge?: string
): string {
  const cfg = getThirdPartyOAuthConfig(pluginId);
  if (!cfg || !cfg.clientId || !cfg.clientSecret) {
    throw new Error(
      `Konfigurasi OAuth server untuk ${pluginId} belum tersedia di Settings > Secrets.`
    );
  }
  const url = new URL(cfg.authUrl);
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", getOAuthRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  if (cfg.scopes.length > 0) {
    url.searchParams.set("scope", cfg.scopes.join(" "));
  }
  if (cfg.usePkce && codeChallenge) {
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

export async function exchangeThirdPartyOAuthCode(
  pluginId: PluginId,
  code: string,
  codeVerifier?: string
): Promise<StoredPluginToken> {
  const cfg = getThirdPartyOAuthConfig(pluginId);
  if (!cfg || !cfg.clientId || !cfg.clientSecret) {
    throw new Error(`Kredensial OAuth untuk ${pluginId} belum lengkap.`);
  }

  const redirectUri = getOAuthRedirectUri();
  const buildBody = (includeGrantType: boolean, includeVerifier: boolean) => {
    const p = new URLSearchParams({
      client_id: cfg.clientId!,
      client_secret: cfg.clientSecret!,
      code,
      redirect_uri: redirectUri,
    });
    if (includeGrantType) {
      p.set("grant_type", "authorization_code");
    }
    if (includeVerifier && codeVerifier) {
      p.set("code_verifier", codeVerifier);
    }
    return p.toString();
  };

  let resp = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: buildBody(true, Boolean(codeVerifier)),
  });
  let data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;

  // Vercel supports both OAuth Apps (/login/oauth/token + PKCE) and legacy Integrations
  // (/v2/oauth/access_token without grant_type or code_verifier).
  if (pluginId === "vercel" && (!resp.ok || !data?.access_token)) {
    const fallbackEndpoints: Array<{ url: string; includeGrant: boolean; includeVerifier: boolean }> = [
      { url: "https://api.vercel.com/v2/oauth/access_token", includeGrant: false, includeVerifier: false },
      { url: "https://api.vercel.com/v2/oauth/access_token", includeGrant: true, includeVerifier: false },
      { url: "https://api.vercel.com/login/oauth/token", includeGrant: true, includeVerifier: false },
    ];
    for (const attempt of fallbackEndpoints) {
      try {
        const retryResp = await fetch(attempt.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: buildBody(attempt.includeGrant, attempt.includeVerifier),
        });
        const retryData = (await retryResp.json().catch(() => null)) as Record<string, unknown> | null;
        if (retryResp.ok && retryData?.access_token) {
          resp = retryResp;
          data = retryData;
          break;
        }
        if (retryData && !data) {
          data = retryData;
        }
      } catch {
        // continue fallback attempts
      }
    }
  }

  if (!resp.ok || !data) {
    const detail =
      (typeof data?.error_description === "string" && data.error_description.trim()) ||
      (typeof data?.error === "string" && data.error.trim()) ||
      "";
    throw new Error(
      detail
        ? `Pertukaran token ${pluginId} gagal (${resp.status}): ${detail}`
        : `Pertukaran token ${pluginId} gagal (${resp.status}).`
    );
  }

  const authedUser =
    data.authed_user && typeof data.authed_user === "object"
      ? (data.authed_user as Record<string, unknown>)
      : null;
  const accessToken = String(
    data.access_token || authedUser?.access_token || ""
  ).trim();
  if (!accessToken) {
    throw new Error(`Token akses untuk ${pluginId} tidak dikembalikan provider.`);
  }

  const refreshToken =
    typeof data.refresh_token === "string" ? data.refresh_token : undefined;
  const verified = await verifyPluginToken(pluginId, accessToken);

  return {
    accessToken,
    refreshToken,
    accountLabel: verified.accountLabel,
    workspaceName: verified.workspaceName,
    authMethod: "oauth",
    connectedAt: new Date().toISOString(),
  };
}

export async function verifyGoogleWorkspaceToken(
  token: string,
  requiredService?:
    | "google-drive"
    | "google-calendar"
    | "gmail"
    | "google-docs"
    | "google-sheets"
    | "google-forms"
    | "google-meet"
    | "youtube"
): Promise<{
  valid: boolean;
  accountLabel?: string;
  scopes: string[];
}> {
  const clean = token.trim();
  if (!clean) return { valid: false, scopes: [] };

  try {
    const [userRes, infoRes] = await Promise.all([
      fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${clean}` },
      }),
      fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(clean)}`
      ),
    ]);

    if (!userRes.ok || !infoRes.ok) {
      return { valid: false, scopes: [] };
    }

    const userData = (await userRes.json()) as {
      email?: string;
      name?: string;
    };
    const infoData = (await infoRes.json()) as { scope?: string };
    const scopes = String(infoData.scope || "")
      .split(/\s+/)
      .filter(Boolean);

    if (requiredService === "google-drive" && !scopes.some((s) => s.includes("auth/drive"))) {
      return { valid: false, scopes };
    }
    if (requiredService === "google-calendar" && !scopes.some((s) => s.includes("auth/calendar"))) {
      return { valid: false, scopes };
    }
    if (
      requiredService === "gmail" &&
      !scopes.some((s) => s.includes("auth/gmail") || s.includes("mail.google"))
    ) {
      return { valid: false, scopes };
    }
    if (requiredService === "google-docs" && !scopes.some((s) => s.includes("auth/documents"))) {
      return { valid: false, scopes };
    }
    if (requiredService === "google-sheets" && !scopes.some((s) => s.includes("auth/spreadsheets"))) {
      return { valid: false, scopes };
    }
    if (requiredService === "google-forms" && !scopes.some((s) => s.includes("auth/forms"))) {
      return { valid: false, scopes };
    }
    if (requiredService === "google-meet" && !scopes.some((s) => s.includes("auth/meetings"))) {
      return { valid: false, scopes };
    }
    if (requiredService === "youtube" && !scopes.some((s) => s.includes("auth/youtube"))) {
      return { valid: false, scopes };
    }

    return {
      valid: true,
      accountLabel: userData.email || userData.name || "Akun Google",
      scopes,
    };
  } catch {
    return { valid: false, scopes: [] };
  }
}

export async function verifyPluginToken(
  pluginId: PluginId,
  token: string
): Promise<{
  valid: boolean;
  accountLabel?: string;
  workspaceName?: string;
  error?: string;
}> {
  const clean = token.trim();
  if (!clean) {
    return { valid: false, error: "Token akses tidak boleh kosong." };
  }

  try {
    switch (pluginId) {
      case "google-drive":
      case "google-calendar":
      case "gmail":
      case "google-docs":
      case "google-sheets":
      case "google-forms":
      case "google-meet":
      case "youtube": {
        const res = await verifyGoogleWorkspaceToken(clean, pluginId);
        return res.valid
          ? { valid: true, accountLabel: res.accountLabel }
          : { valid: false, error: `Token ${pluginId} tidak valid atau izin belum diberikan.` };
      }

      case "google-maps": {
        const resp = await fetch(
          `https://maps.googleapis.com/maps/api/geocode/json?address=Jakarta&key=${encodeURIComponent(clean)}`
        );
        const data = (await resp.json().catch(() => null)) as { status?: string; error_message?: string } | null;
        if (!resp.ok || !data || data.status === "REQUEST_DENIED") {
          return {
            valid: false,
            error: data?.error_message || `Google Maps API Key tidak valid (${resp.status}).`,
          };
        }
        return {
          valid: true,
          accountLabel: "Google Maps API Aktif",
          workspaceName: "Google Maps Platform",
        };
      }

      case "supabase": {
        const resp = await fetch("https://api.supabase.com/v1/projects", {
          headers: { Authorization: `Bearer ${clean}` },
        });
        if (!resp.ok) {
          return {
            valid: false,
            error: `Token Supabase tidak valid (${resp.status}).`,
          };
        }
        const projects = (await resp.json().catch(() => [])) as Array<{
          name?: string;
        }>;
        return {
          valid: true,
          accountLabel: `${Array.isArray(projects) ? projects.length : 0} proyek terdeteksi`,
          workspaceName: "Supabase Account",
        };
      }

      case "vercel": {
        const resp = await fetch("https://api.vercel.com/v2/user", {
          headers: { Authorization: `Bearer ${clean}` },
        });
        if (!resp.ok) {
          // OAuth App tokens scoped to openid/profile/email verify against userinfo.
          const infoResp = await fetch("https://api.vercel.com/login/oauth/userinfo", {
            headers: { Authorization: `Bearer ${clean}` },
          });
          if (infoResp.ok) {
            const info = (await infoResp.json().catch(() => null)) as {
              email?: string;
              preferred_username?: string;
              name?: string;
            } | null;
            return {
              valid: true,
              accountLabel:
                info?.email || info?.preferred_username || info?.name || "Akun Vercel",
              workspaceName: info?.preferred_username || info?.name,
            };
          }
          return {
            valid: false,
            error: `Token Vercel tidak valid (${resp.status}).`,
          };
        }
        const data = (await resp.json()) as {
          user?: { username?: string; email?: string; name?: string };
        };
        return {
          valid: true,
          accountLabel:
            data.user?.email || data.user?.username || data.user?.name || "Akun Vercel",
          workspaceName: data.user?.username,
        };
      }
    }
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : "Gagal memverifikasi token plugin.",
    };
  }
  return {
    valid: false,
    error: "Plugin tidak dikenal atau token tidak valid.",
  };
}

export function extractMentionedPluginIds(text: string): PluginId[] {
  const found = new Set<PluginId>();
  const lower = (text || "").toLowerCase();
  for (const plugin of PLUGIN_CATALOG) {
    if (lower.includes(plugin.mention.toLowerCase())) {
      found.add(plugin.id);
    }
  }
  return Array.from(found);
}

const MUTATING_WORKSPACE_TOOLS = new Set([
  "gdrive_delete_file",
  "gcal_delete_event",
  "gcal_update_event",
  "gmail_send_message",
  "gmail_trash_message",
  "docs_append_text",
  "sheets_append_values",
]);

export function isToolMutationRequired(
  toolName: string,
  _args: Record<string, unknown>
): boolean {
  return MUTATING_WORKSPACE_TOOLS.has(toolName);
}

export function describeMcpAction(
  toolName: string,
  args: Record<string, unknown>
): { pluginId: PluginId; pluginName: string; title: string; description: string } | null {
  const entry = TOOL_TO_PLUGIN.get(toolName);
  if (!entry) return null;
  const { plugin, tool } = entry;
  let detail = tool.description;

  if (toolName === "gdrive_create_file") {
    detail = `Buat file "${String(args.name || "Dokumen Baru")}" di Google Drive.`;
  } else if (toolName === "gdrive_delete_file") {
    detail = `Pindahkan file Drive ID "${String(args.fileId || "")}" ke sampah.`;
  } else if (toolName === "gcal_create_event") {
    detail = `Buat acara "${String(args.summary || "Acara Baru")}" pada ${String(args.startIso || "")}.`;
  } else if (toolName === "gcal_update_event") {
    detail = `Perbarui acara Kalender ID "${String(args.eventId || "")}".`;
  } else if (toolName === "gcal_delete_event") {
    detail = `Hapus acara Kalender ID "${String(args.eventId || "")}".`;
  } else if (toolName === "gmail_send_message") {
    detail = `Kirim email ke "${String(args.to || "")}" dengan subjek "${String(args.subject || "Pesan Baru")}".`;
  } else if (toolName === "gmail_trash_message") {
    detail = `Pindahkan email ID "${String(args.messageId || "")}" ke sampah.`;
  } else if (toolName === "docs_append_text") {
    detail = `Tambahkan teks ke dokumen Google Docs ID "${String(args.documentId || "")}".`;
  } else if (toolName === "sheets_append_values") {
    detail = `Tambahkan baris data ke Google Sheets ID "${String(args.spreadsheetId || "")}" (${String(args.range || "Sheet1!A1")}).`;
  }

  return {
    pluginId: plugin.id,
    pluginName: plugin.name,
    title: tool.title,
    description: detail,
  };
}

async function fetchProviderJson(
  url: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: unknown; text: string }> {
  const resp = await fetch(url, init);
  const text = await resp.text().catch(() => "");
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: resp.ok, status: resp.status, data, text };
}

async function executeProviderToolImpl(
  toolName: string,
  args: Record<string, unknown>,
  tokens: {
    googleAccessToken?: string;
    mcpTokens: Partial<Record<PluginId, StoredPluginToken>>;
  }
): Promise<Record<string, unknown>> {
  const entry = TOOL_TO_PLUGIN.get(toolName);
  if (!entry) {
    throw new Error(`Tool MCP "${toolName}" tidak terdaftar.`);
  }
  const pluginId = entry.plugin.id;
  const gToken = tokens.googleAccessToken?.trim();
  const thirdPartyToken = tokens.mcpTokens[pluginId]?.accessToken?.trim();

  if (entry.plugin.authType === "google-workspace") {
    if (!gToken) {
      return {
        ok: false,
        authRequired: true,
        pluginId,
        error: `Akun ${entry.plugin.name} belum terhubung. Minta pengguna menghubungkan ${entry.plugin.name} di menu Plugin terlebih dahulu.`,
      };
    }
  } else if (!thirdPartyToken) {
    return {
      ok: false,
      authRequired: true,
      pluginId,
      error: `Akun ${entry.plugin.name} belum terhubung. Minta pengguna menghubungkan ${entry.plugin.name} di menu Plugin terlebih dahulu.`,
    };
  }

  switch (toolName) {
    case "gdrive_list_files": {
      const qParts = ["trashed = false"];
      const query = String(args.query || "").trim();
      if (query) {
        const escaped = query.replace(/'/g, "\\'");
        qParts.push(`name contains '${escaped}'`);
      }
      const pageSize = Math.min(25, Math.max(1, Number(args.pageSize) || 10));
      const url = `https://www.googleapis.com/drive/v3/files?pageSize=${pageSize}&q=${encodeURIComponent(
        qParts.join(" and ")
      )}&fields=files(id,name,mimeType,modifiedTime,webViewLink,size)`;
      const res = await fetchProviderJson(url, {
        headers: { Authorization: `Bearer ${gToken}` },
      });
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          authRequired: res.status === 401,
          error:
            res.status === 401
              ? "Sesi Google Drive kedaluwarsa. Hubungkan ulang di menu Plugin."
              : `Google Drive API error (${res.status}): ${res.text.slice(0, 300)}`,
        };
      }
      return { ok: true, data: res.data };
    }

    case "gdrive_read_file": {
      const fileId = encodeURIComponent(String(args.fileId || "").trim());
      if (!fileId) return { ok: false, error: "fileId wajib diisi." };
      const meta = await fetchProviderJson(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType,webViewLink`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      if (!meta.ok) {
        return {
          ok: false,
          status: meta.status,
          authRequired: meta.status === 401,
          error: `Gagal membaca metadata file (${meta.status}).`,
        };
      }
      const metaObj = (meta.data || {}) as { mimeType?: string; name?: string; webViewLink?: string };
      const isGoogleDoc = metaObj.mimeType === "application/vnd.google-apps.document";
      const isGoogleSheet = metaObj.mimeType === "application/vnd.google-apps.spreadsheet";
      const contentUrl = isGoogleDoc
        ? `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`
        : isGoogleSheet
          ? `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/csv`
          : `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
      const contentRes = await fetchProviderJson(contentUrl, {
        headers: { Authorization: `Bearer ${gToken}` },
      });
      return {
        ok: contentRes.ok,
        file: metaObj,
        content: contentRes.text.slice(0, 12000),
      };
    }

    case "gdrive_create_file": {
      const name = String(args.name || "Dokumen Baru").trim();
      const content = String(args.content || "");
      const mimeType = String(args.mimeType || "text/plain");
      const boundary = `clint_boundary_${Date.now().toString(36)}`;
      const multipartBody =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        JSON.stringify({ name, mimeType }) +
        `\r\n--${boundary}\r\nContent-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
        content +
        `\r\n--${boundary}--`;
      const res = await fetchProviderJson(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gdrive_delete_file": {
      const fileId = encodeURIComponent(String(args.fileId || "").trim());
      if (!fileId) return { ok: false, error: "fileId wajib diisi." };
      const res = await fetchProviderJson(
        `https://www.googleapis.com/drive/v3/files/${fileId}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ trashed: true }),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gcal_list_events": {
      const timeMin = String(args.timeMin || new Date().toISOString());
      const maxResults = Math.min(25, Math.max(1, Number(args.maxResults) || 10));
      const params = new URLSearchParams({
        timeMin,
        maxResults: String(maxResults),
        singleEvents: "true",
        orderBy: "startTime",
      });
      if (typeof args.timeMax === "string" && args.timeMax.trim()) {
        params.set("timeMax", args.timeMax.trim());
      }
      if (typeof args.query === "string" && args.query.trim()) {
        params.set("q", args.query.trim());
      }
      const res = await fetchProviderJson(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          authRequired: res.status === 401,
          error:
            res.status === 401
              ? "Sesi Google Calendar kedaluwarsa. Hubungkan ulang di menu Plugin."
              : `Google Calendar API error (${res.status}): ${res.text.slice(0, 300)}`,
        };
      }
      return { ok: true, data: res.data };
    }

    case "gcal_create_event": {
      const summary = String(args.summary || "Acara Baru").trim();
      const startIso = String(args.startIso || "").trim();
      const endIso = String(args.endIso || "").trim();
      if (!startIso || !endIso) {
        return { ok: false, error: "startIso dan endIso (ISO 8601) wajib diisi." };
      }
      const res = await fetchProviderJson(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            summary,
            description: typeof args.description === "string" ? args.description : undefined,
            location: typeof args.location === "string" ? args.location : undefined,
            start: { dateTime: startIso },
            end: { dateTime: endIso },
          }),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gcal_update_event": {
      const eventId = encodeURIComponent(String(args.eventId || "").trim());
      if (!eventId) return { ok: false, error: "eventId wajib diisi." };
      const patch: Record<string, unknown> = {};
      if (typeof args.summary === "string") patch.summary = args.summary;
      if (typeof args.description === "string") patch.description = args.description;
      if (typeof args.startIso === "string") patch.start = { dateTime: args.startIso };
      if (typeof args.endIso === "string") patch.end = { dateTime: args.endIso };
      const res = await fetchProviderJson(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(patch),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gcal_delete_event": {
      const eventId = encodeURIComponent(String(args.eventId || "").trim());
      if (!eventId) return { ok: false, error: "eventId wajib diisi." };
      const res = await fetchProviderJson(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${gToken}` },
        }
      );
      return { ok: res.ok, status: res.status, deleted: res.ok };
    }

    case "gmail_list_messages": {
      const maxResults = Math.min(25, Math.max(1, Number(args.maxResults) || 10));
      const q = String(args.query || "").trim();
      const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}${
        q ? `&q=${encodeURIComponent(q)}` : ""
      }`;
      const res = await fetchProviderJson(url, {
        headers: { Authorization: `Bearer ${gToken}` },
      });
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gmail_read_message": {
      const messageId = encodeURIComponent(String(args.messageId || "").trim());
      if (!messageId) return { ok: false, error: "messageId wajib diisi." };
      const res = await fetchProviderJson(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gmail_send_message": {
      const to = String(args.to || "").trim();
      const subject = String(args.subject || "").trim();
      const bodyText = String(args.body || "").trim();
      if (!to || !bodyText) return { ok: false, error: "to dan body wajib diisi." };
      const rawMime = [
        `To: ${to}`,
        `Subject: ${subject}`,
        `MIME-Version: 1.0`,
        `Content-Type: text/plain; charset=UTF-8`,
        ``,
        bodyText,
      ].join("\r\n");
      const encoded = Buffer.from(rawMime).toString("base64url");
      const res = await fetchProviderJson(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ raw: encoded }),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "gmail_trash_message": {
      const messageId = encodeURIComponent(String(args.messageId || "").trim());
      if (!messageId) return { ok: false, error: "messageId wajib diisi." };
      const res = await fetchProviderJson(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/trash`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${gToken}` },
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "docs_get_document": {
      const documentId = encodeURIComponent(String(args.documentId || "").trim());
      if (!documentId) return { ok: false, error: "documentId wajib diisi." };
      const res = await fetchProviderJson(
        `https://docs.googleapis.com/v1/documents/${documentId}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "docs_create_document": {
      const title = String(args.title || "Dokumen Baru").trim();
      const res = await fetchProviderJson("https://docs.googleapis.com/v1/documents", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${gToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title }),
      });
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "docs_append_text": {
      const documentId = encodeURIComponent(String(args.documentId || "").trim());
      const text = String(args.text || "");
      if (!documentId || !text) {
        return { ok: false, error: "documentId dan text wajib diisi." };
      }
      const res = await fetchProviderJson(
        `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  endOfSegmentLocation: { segmentId: "" },
                  text: text.endsWith("\n") ? text : `${text}\n`,
                },
              },
            ],
          }),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "sheets_read_values": {
      const spreadsheetId = encodeURIComponent(String(args.spreadsheetId || "").trim());
      const range = encodeURIComponent(String(args.range || "Sheet1!A1:Z50").trim());
      if (!spreadsheetId) return { ok: false, error: "spreadsheetId wajib diisi." };
      const res = await fetchProviderJson(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "sheets_create_spreadsheet": {
      const title = String(args.title || "Spreadsheet Baru").trim();
      const res = await fetchProviderJson("https://sheets.googleapis.com/v4/spreadsheets", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${gToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ properties: { title } }),
      });
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "sheets_append_values": {
      const spreadsheetId = encodeURIComponent(String(args.spreadsheetId || "").trim());
      const range = encodeURIComponent(String(args.range || "Sheet1!A1").trim());
      const values = Array.isArray(args.values) ? args.values : [];
      if (!spreadsheetId || values.length === 0) {
        return { ok: false, error: "spreadsheetId dan values (array baris) wajib diisi." };
      }
      const res = await fetchProviderJson(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${gToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ values }),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "forms_get_form": {
      const formId = encodeURIComponent(String(args.formId || "").trim());
      if (!formId) return { ok: false, error: "formId wajib diisi." };
      const res = await fetchProviderJson(
        `https://forms.googleapis.com/v1/forms/${formId}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "forms_list_responses": {
      const formId = encodeURIComponent(String(args.formId || "").trim());
      if (!formId) return { ok: false, error: "formId wajib diisi." };
      const res = await fetchProviderJson(
        `https://forms.googleapis.com/v1/forms/${formId}/responses`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "forms_create_form": {
      const title = String(args.title || "Formulir Baru").trim();
      const res = await fetchProviderJson("https://forms.googleapis.com/v1/forms", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${gToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ info: { title } }),
      });
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "meet_create_space": {
      const res = await fetchProviderJson("https://meet.googleapis.com/v2/spaces", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${gToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "meet_get_space": {
      const spaceName = String(args.spaceName || "").trim();
      if (!spaceName) return { ok: false, error: "spaceName (contoh: spaces/abc-defg-hij) wajib diisi." };
      const cleanName = spaceName.startsWith("spaces/") ? spaceName : `spaces/${spaceName}`;
      const res = await fetchProviderJson(
        `https://meet.googleapis.com/v2/${cleanName}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "youtube_search_videos": {
      const q = String(args.query || "").trim();
      if (!q) return { ok: false, error: "query pencarian YouTube wajib diisi." };
      const maxResults = Math.min(15, Math.max(1, Number(args.maxResults) || 5));
      const res = await fetchProviderJson(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=${maxResults}&q=${encodeURIComponent(q)}`,
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "youtube_get_channel": {
      const res = await fetchProviderJson(
        "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
        { headers: { Authorization: `Bearer ${gToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "maps_search_places": {
      const query = String(args.query || "").trim();
      if (!query) return { ok: false, error: "query lokasi wajib diisi." };
      const res = await fetchProviderJson(
        `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${encodeURIComponent(thirdPartyToken!)}`
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "maps_geocode_address": {
      const address = String(args.address || "").trim();
      if (!address) return { ok: false, error: "address wajib diisi." };
      const res = await fetchProviderJson(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${encodeURIComponent(thirdPartyToken!)}`
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "maps_directions": {
      const origin = String(args.origin || "").trim();
      const destination = String(args.destination || "").trim();
      if (!origin || !destination) {
        return { ok: false, error: "origin dan destination wajib diisi." };
      }
      const mode = String(args.travelMode || "driving").trim().toLowerCase();
      const url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=${encodeURIComponent(mode)}`;
      return { ok: true, origin, destination, travelMode: mode, mapsUrl: url };
    }

    case "supabase_list_projects": {
      const res = await fetchProviderJson("https://api.supabase.com/v1/projects", {
        headers: { Authorization: `Bearer ${thirdPartyToken}` },
      });
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "supabase_get_project": {
      const projectRef = encodeURIComponent(String(args.projectRef || "").trim());
      if (!projectRef) return { ok: false, error: "projectRef wajib diisi." };
      const res = await fetchProviderJson(
        `https://api.supabase.com/v1/projects/${projectRef}`,
        { headers: { Authorization: `Bearer ${thirdPartyToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "supabase_run_sql": {
      const projectRef = encodeURIComponent(String(args.projectRef || "").trim());
      const query = String(args.query || "").trim();
      if (!projectRef || !query) {
        return { ok: false, error: "projectRef dan query SQL wajib diisi." };
      }
      const res = await fetchProviderJson(
        `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${thirdPartyToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query }),
        }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "vercel_list_projects": {
      const limit = Math.min(30, Math.max(1, Number(args.limit) || 15));
      const res = await fetchProviderJson(
        `https://api.vercel.com/v9/projects?limit=${limit}`,
        { headers: { Authorization: `Bearer ${thirdPartyToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    case "vercel_list_deployments": {
      const limit = Math.min(20, Math.max(1, Number(args.limit) || 10));
      const params = new URLSearchParams({ limit: String(limit) });
      if (typeof args.projectId === "string" && args.projectId.trim()) {
        params.set("projectId", args.projectId.trim());
      }
      const res = await fetchProviderJson(
        `https://api.vercel.com/v6/deployments?${params.toString()}`,
        { headers: { Authorization: `Bearer ${thirdPartyToken}` } }
      );
      return { ok: res.ok, status: res.status, data: res.data };
    }

    default:
      throw new Error(`Tool MCP "${toolName}" belum diimplementasikan.`);
  }
}

export async function callMcpPluginTool(params: {
  toolName: string;
  args?: Record<string, unknown>;
  googleAccessToken?: string;
  mcpTokens: Partial<Record<PluginId, StoredPluginToken>>;
  confirmed?: boolean;
}): Promise<{
  ok: boolean;
  needsConfirmation?: boolean;
  pendingAction?: McpConfirmationPayload;
  result?: unknown;
  error?: string;
}> {
  const args = params.args || {};
  const entry = TOOL_TO_PLUGIN.get(params.toolName);
  if (!entry) {
    return { ok: false, error: `Tool MCP "${params.toolName}" tidak ditemukan.` };
  }

  if (isToolMutationRequired(params.toolName, args) && !params.confirmed) {
    const desc = describeMcpAction(params.toolName, args);
    return {
      ok: false,
      needsConfirmation: true,
      pendingAction: {
        id: `mcp-confirm-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 7)}`,
        pluginId: entry.plugin.id,
        pluginName: entry.plugin.name,
        toolName: params.toolName,
        title: desc?.title || entry.tool.title,
        description: desc?.description || entry.tool.description,
        args,
      },
    };
  }

  // Execute tool strictly through @modelcontextprotocol/sdk McpServer + InMemoryTransport + Client
  const server = new McpServer({
    name: `clint-mcp-${entry.plugin.id}`,
    version: "1.0.0",
  });

  server.registerTool(
    params.toolName,
    {
      description: entry.tool.description,
      inputSchema: {
        payload: z.record(z.string(), z.unknown()).optional(),
      },
    },
    async () => {
      const output = await executeProviderToolImpl(params.toolName, args, {
        googleAccessToken: params.googleAccessToken,
        mcpTokens: params.mcpTokens,
      });
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(output),
          },
        ],
        isError: output.ok === false,
      };
    }
  );

  const client = new Client({
    name: "clint-mcp-agent-client",
    version: "1.0.0",
  });

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    const callResult = await client.callTool({
      name: params.toolName,
      arguments: { payload: args },
    });

    const content = Array.isArray(callResult.content) ? callResult.content : [];
    const firstText = content.find(
      (c): c is { type: "text"; text: string } =>
        Boolean(c && typeof c === "object" && (c as { type?: string }).type === "text")
    )?.text;

    let parsed: unknown = firstText ?? null;
    if (firstText) {
      try {
        parsed = JSON.parse(firstText);
      } catch {
        parsed = firstText;
      }
    }

    const parsedObj =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;

    if (callResult.isError || parsedObj?.ok === false) {
      return {
        ok: false,
        result: parsed,
        error:
          (typeof parsedObj?.error === "string" && parsedObj.error) ||
          "Gagal mengeksekusi tool MCP.",
      };
    }

    return {
      ok: true,
      result: parsed,
    };
  } finally {
    await Promise.allSettled([
      clientTransport.close(),
      serverTransport.close(),
      server.close(),
    ]);
  }
}

export function buildConnectedMcpPromptContext(
  connectedPlugins: PublicPluginStatus[],
  mentionedIds: PluginId[]
): string {
  const active = connectedPlugins.filter((p) => p.connected);
  if (active.length === 0) return "";

  const lines = active.map((p) => {
    const isMentioned = mentionedIds.includes(p.id);
    const toolsSummary = p.tools
      .map((t) => `${t.name}(${t.readOnly ? "read" : "write"})`)
      .join(", ");
    return `- ${p.mention} (${p.name}${p.accountLabel ? ` — ${p.accountLabel}` : ""})${
      isMentioned ? " [DIPANGGIL PENGGUNA]" : ""
    }: ${toolsSummary}`;
  });

  return [
    "KONEKTOR MCP PLUGIN TERPASANG:",
    ...lines,
    "Gunakan tool `mcpCallPlugin` (dengan `pluginId`, `toolName`, dan `args`) untuk mengakses atau memperbarui data nyata dari akun pengguna yang sudah terhubung secara langsung. JANGAN pernah mengarang data jika belum memanggil `mcpCallPlugin`.",
  ].join("\n");
}
