import fs from "fs";
import path from "path";
import { workspaceListFiles, workspaceReadFile } from "./agentWorkspace.ts";

export type AntiSlopScope = "all" | "ui" | "copy" | "code" | "layout" | "human";

export interface AntiSlopIssue {
  ruleId: string;
  category: Exclude<AntiSlopScope, "all">;
  severity: "error" | "warning";
  file: string;
  line?: number;
  pattern: string;
  suggestion: string;
}

export interface ContrastAuditResult {
  foreground: string;
  background: string;
  ratio: number;
  passesAA: boolean;
  passesLargeAA: boolean;
  passesAAA: boolean;
  level: string;
}

export interface AntiSlopAuditReport {
  passed: boolean;
  score: number;
  totalIssues: number;
  errorCount: number;
  warningCount: number;
  filesScanned: number;
  summary: string;
  contrastResult?: ContrastAuditResult;
  issues: AntiSlopIssue[];
  checklist: string[];
}

const UNICODE_EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

// WCAG 2.1/2.2 relative luminance using exact standard coefficients (matching antislop-human/contrast-check.py)
function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function relativeLuminance([r8, g8, b8]: [number, number, number]): number {
  const toLinear = (c8: number) => {
    const srgb = c8 / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}

export function checkWcagContrast(
  foregroundHex: string,
  backgroundHex: string
): ContrastAuditResult | null {
  const fg = parseHexRgb(foregroundHex);
  const bg = parseHexRgb(backgroundHex);
  if (!fg || !bg) return null;

  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  const passesAA = ratio >= 4.5;
  const passesLargeAA = ratio >= 3.0;
  const passesAAA = ratio >= 7.0;
  const level = passesAAA
    ? "AAA (Teks normal & kecil)"
    : passesAA
      ? "AA (Teks normal & komponen UI)"
      : passesLargeAA
        ? "AA Large / Komponen UI saja (>=3:1)"
        : "GAGAL WCAG AA (<3:1)";

  return {
    foreground: foregroundHex.trim(),
    background: backgroundHex.trim(),
    ratio,
    passesAA,
    passesLargeAA,
    passesAAA,
    level,
  };
}

interface RuleCheck {
  ruleId: string;
  category: Exclude<AntiSlopScope, "all">;
  severity: "error" | "warning";
  fileTypes?: Set<string>;
  regex: RegExp;
  label: string;
  suggestion: string;
}

const CODE_RULES: RuleCheck[] = [
  {
    ruleId: "R-04",
    category: "ui",
    severity: "error",
    regex: UNICODE_EMOJI_RE,
    label: "Penggunaan emoji Unicode terdeteksi",
    suggestion:
      "Ganti emoji Unicode dengan ikon vektor dari lucide-react / lucide.dev atau fontawesome.com.",
  },
  {
    ruleId: "R-01",
    category: "ui",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "css", "scss", "jsx", "tsx", "vue", "svelte"]),
    regex: /\b(from-purple-\d+|via-purple-\d+|to-indigo-\d+|from-indigo-\d+.*to-purple-\d+)\b/i,
    label: "Gradasi ungu/indigo default generik",
    suggestion:
      "Gunakan palet warna yang disepakati atau arah visual produk yang spesifik, bukan gradasi ungu-indigo bawaan AI.",
  },
  {
    ruleId: "R-19",
    category: "ui",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "vue", "svelte"]),
    regex: /\b(animate-bounce|animate-pulse)\b[^"\n>]{0,60}\b(rounded-full|w-2|h-2|size-2|badge|pill)\b|\b(rounded-full|w-2|h-2|size-2)\b[^"\n>]{0,60}\b(animate-ping|animate-pulse|animate-bounce)\b/i,
    label: "Titik atau elemen berkedip dekoratif tanpa status nyata",
    suggestion:
      "Hapus animasi pulse/ping/bounce permanen pada badge statis; pakai animasi hanya untuk status streaming atau proses nyata.",
  },
  {
    ruleId: "R-14",
    category: "ui",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "vue", "svelte"]),
    regex: /\bborder-l-4\b/,
    label: "Garis aksen border-l-4 generik",
    suggestion:
      "Ganti border-l-4 dekoratif dengan hierarki tipografi, border tipis seragam, atau jarak ruang yang bersih.",
  },
  {
    ruleId: "R-23",
    category: "ui",
    severity: "error",
    regex: /\b(John\s+Doe|Jane\s+Doe|johndoe@example\.com|99\.9%\s*uptime|Let'?s\s+build\s+something)\b/i,
    label: "Data placeholder atau testimoni fiktif terdeteksi",
    suggestion:
      "Ganti dengan data nyata, label [REAL DATA], atau placeholder jujur seperti 'Nama Anda' / 'email@domain.com'.",
  },
  {
    ruleId: "R-31",
    category: "code",
    severity: "warning",
    fileTypes: new Set(["js", "ts", "jsx", "tsx", "css", "scss", "py"]),
    regex: /(\/\/|\/\*|#)\s*([=-]{4,}|Step\s+\d+\s*:|(Main|Core|Business|Helper)\s+(logic|function)|TODO:\s*(improve|optimize|add more validation|future)|\bend\s+(if|for|while|function)\b)/i,
    label: "Komentar kode AI slop (banner dekoratif, narasi langkah, label kosong, atau TODO kabur)",
    suggestion:
      "Hapus komentar banner/narasi baris-per-baris. Tulis komentar singkat 1 baris hanya jika menjelaskan alasan teknis atau edge case.",
  },
  {
    ruleId: "R-16",
    category: "copy",
    severity: "warning",
    regex: /\b(supercharge|empower|unlock\s+your|elevate\s+your|game[- ]changer|delve\s+into|vibrant\s+tapestry|in\s+today'?s\s+fast[- ]paced\s+(world|digital\s+landscape)|seamless\s+synergy|myriad\s+of|testament\s+to|cutting[- ]edge|next[- ]level|i\s+hope\s+this\s+helps|feel\s+free\s+to\s+ask|let\s+me\s+know\s+if\s+you\s+need|experts\s+say|studies\s+show|merevolusi|tak\s+tertandingi|di\s+era\s+digital\s+saat\s+ini|sinergi\s+tanpa\s+batas|buka\s+potensi\s+penuh|semoga\s+membantu|jangan\s+ragu\s+untuk\s+bertanya)\b/i,
    label: "Copywriting klise, weasel phrase, atau kalimat penutup robotik",
    suggestion:
      "Tulis dengan kata kerja konkret dan fakta kemampuan nyata produk tanpa ungkapan klise pemasaran atau basa-basi chatbot.",
  },
  {
    ruleId: "R-02",
    category: "copy",
    severity: "warning",
    regex: /!{2,}/,
    label: "Penumpukan tanda seru",
    suggestion:
      "Gunakan tanda baca netral atau maksimal satu tanda seru di tempat yang memang membutuhkan penekanan.",
  },
  {
    ruleId: "R-02",
    category: "copy",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "vue", "svelte", "md", "mdx", "txt"]),
    regex: /\u2014/,
    label: "Penggunaan em dash (—) pada teks UI atau copywriting",
    suggestion:
      "Ganti em dash (—) dengan koma, titik, titik dua, atau tanda hubung biasa agar teks terbaca natural.",
  },
  {
    ruleId: "R-09",
    category: "ui",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "vue", "svelte"]),
    regex: />\s*(AI[- ]Powered|Powered\s+by\s+AI|Beta\s+Release|Next[- ]Gen\s+AI)\s*</i,
    label: "Badge kapsul dekoratif generik di atas konten (R-09)",
    suggestion:
      "Hapus badge kapsul generik seperti 'AI Powered' atau 'Beta'; biarkan tipografi dan produk langsung menjelaskan nilainya.",
  },
  {
    ruleId: "R-15",
    category: "copy",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "vue", "svelte"]),
    regex: /<(?:button|a)\b[^>]*>\s*(Get\s+Started|Learn\s+More|Try\s+Now|Click\s+Here|Read\s+More)\s*<\/(?:button|a)>/i,
    label: "Label CTA generik tanpa tindakan spesifik (R-15)",
    suggestion:
      "Gunakan label tombol yang spesifik terhadap aksi nyata pengguna, misalnya 'Buka Workspace' atau 'Unduh Laporan'.",
  },
  {
    ruleId: "R-36",
    category: "copy",
    severity: "error",
    regex: /\b(SOC\s*2\s*(?:Type\s*(?:I|II))?|ISO\s*27001|HIPAA\s+compliant|300%\s+faster|10x\s+faster|99\.99%\s+SLA)\b/i,
    label: "Klaim kepatuhan atau performa tidak terverifikasi (R-36)",
    suggestion:
      "Hapus klaim sertifikasi atau persentase peningkatan yang tidak berasal dari fakta nyata atau bukti pengguna.",
  },
  {
    ruleId: "R-39",
    category: "human",
    severity: "error",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "vue", "svelte"]),
    regex: /<(div|span)\b[^>]*\bonClick\s*=/i,
    label: "Elemen div/span dipakai sebagai tombol kontrol",
    suggestion:
      "Gunakan elemen native <button type=\"button\"> untuk aksi atau <a href=\"...\"> untuk navigasi agar aksesibel bagi keyboard dan screen reader.",
  },
  {
    ruleId: "R-32",
    category: "human",
    severity: "error",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "css", "scss"]),
    regex: /outline\s*:\s*(none|0)\b(?![\s\S]{0,120}focus-visible|[\s\S]{0,120}box-shadow|[\s\S]{0,120}ring)/i,
    label: "Indikator fokus dihapus (outline: none) tanpa pengganti terlihat",
    suggestion:
      "Pertahankan outline atau ganti dengan focus-visible:ring-2 / outline-2 agar pengguna keyboard tetap dapat melacak fokus.",
  },
  {
    ruleId: "R-03",
    category: "layout",
    severity: "warning",
    fileTypes: new Set(["html", "htm", "jsx", "tsx", "css"]),
    regex: /\b(w-\[(?:[4-9]\d{2}|1\d{3})px\]|min-w-\[(?:[4-9]\d{2}|1\d{3})px\]|(?:min-)?width\s*:\s*(?:[4-9]\d{2}|1\d{3})px\b)/i,
    label: "Lebar piksel tetap berukuran besar berisiko memicu komponen keluar layar di HP",
    suggestion:
      "Gunakan lebar fluida (w-full max-w-[...]) atau breakpoint responsif (lg:w-[...]) dan min-w-0 agar komponen tidak melampaui layar mobile.",
  },
];

function scanTextLines(
  fileName: string,
  ext: string,
  content: string,
  scope: AntiSlopScope
): AntiSlopIssue[] {
  const issues: AntiSlopIssue[] = [];
  const lines = content.split(/\r?\n/);

  for (const rule of CODE_RULES) {
    if (scope !== "all" && rule.category !== scope) continue;
    if (rule.fileTypes && ext && !rule.fileTypes.has(ext)) continue;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (rule.regex.test(line)) {
        issues.push({
          ruleId: rule.ruleId,
          category: rule.category,
          severity: rule.severity,
          file: fileName,
          line: i + 1,
          pattern: rule.label,
          suggestion: rule.suggestion,
        });
        if (issues.filter((x) => x.file === fileName && x.ruleId === rule.ruleId).length >= 3) {
          break;
        }
      }
    }
  }

  // Whole-file checks for HTML landmark & <img> alt
  if ((scope === "all" || scope === "human") && (ext === "html" || ext === "htm")) {
    if (/<html\b/i.test(content) && !/<html\b[^>]*\blang\s*=/i.test(content)) {
      issues.push({
        ruleId: "R-39",
        category: "human",
        severity: "warning",
        file: fileName,
        pattern: "Tag <html> belum memiliki atribut lang",
        suggestion: "Tambahkan atribut lang (misalnya lang=\"id\" atau lang=\"en\") pada tag <html>.",
      });
    }
    if (/<head\b/i.test(content) && !/<title\b[^>]*>[^<]+<\/title>/i.test(content)) {
      issues.push({
        ruleId: "R-39",
        category: "human",
        severity: "warning",
        file: fileName,
        pattern: "Halaman HTML belum memiliki tag <title> yang terisi",
        suggestion: "Tambahkan tag <title> deskriptif di dalam <head>.",
      });
    }
    if (/<body\b/i.test(content) && !/<main\b/i.test(content) && !/id=["']root["']/i.test(content)) {
      issues.push({
        ruleId: "R-39",
        category: "human",
        severity: "warning",
        file: fileName,
        pattern: "Landmark <main> tidak ditemukan pada dokumen HTML statis",
        suggestion: "Bungkus konten utama halaman dengan elemen semantik <main>.",
      });
    }
    const imgTags = content.match(/<img\b[^>]*>/gi) || [];
    for (const tag of imgTags) {
      if (!/\balt\s*=/i.test(tag)) {
        issues.push({
          ruleId: "R-39",
          category: "human",
          severity: "warning",
          file: fileName,
          pattern: "Elemen <img> tanpa atribut alt",
          suggestion: "Tambahkan alt yang deskriptif atau alt=\"\" jika murni gambar dekoratif.",
        });
        break;
      }
    }
  }

  return issues;
}

export function runAntiSlopAudit(params: {
  taskId?: string;
  targetPath?: string;
  codeOrText?: string;
  scope?: AntiSlopScope;
  foregroundHex?: string;
  backgroundHex?: string;
}): AntiSlopAuditReport {
  const scope: AntiSlopScope = params.scope || "all";
  const issues: AntiSlopIssue[] = [];
  let filesScanned = 0;

  let contrastResult: ContrastAuditResult | undefined;
  if (params.foregroundHex && params.backgroundHex) {
    const cr = checkWcagContrast(params.foregroundHex, params.backgroundHex);
    if (cr) {
      contrastResult = cr;
      if (!cr.passesAA && (scope === "all" || scope === "human")) {
        issues.push({
          ruleId: "R-25",
          category: "human",
          severity: cr.passesLargeAA ? "warning" : "error",
          file: "color-contrast",
          pattern: `Rasio kontras ${cr.foreground} vs ${cr.background} hanya ${cr.ratio}:1 (${cr.level})`,
          suggestion:
            "Tingkatkan kontras hingga minimal 4.5:1 untuk teks normal atau 3.0:1 untuk teks besar & kontrol UI.",
        });
      }
    }
  }

  if (typeof params.codeOrText === "string" && params.codeOrText.trim().length > 0) {
    const ext = params.targetPath
      ? path.extname(params.targetPath).replace(/^\./, "").toLowerCase()
      : "";
    filesScanned = 1;
    issues.push(
      ...scanTextLines(params.targetPath || "inline-input", ext, params.codeOrText, scope)
    );
  } else if (params.taskId) {
    const files = workspaceListFiles(params.taskId).filter((f) => {
      if (params.targetPath) {
        return f.path === params.targetPath.replace(/^\/+/, "");
      }
      return /\.(html|htm|css|scss|js|jsx|ts|tsx|md|mdx|txt|json|vue|svelte)$/i.test(
        f.path
      );
    });
    for (const fileInfo of files.slice(0, 40)) {
      try {
        const readRes = workspaceReadFile(params.taskId, fileInfo.path);
        const ext = path.extname(fileInfo.path).replace(/^\./, "").toLowerCase();
        filesScanned += 1;
        issues.push(...scanTextLines(fileInfo.path, ext, readRes.content, scope));
      } catch {
        // Ignore unreadable binary/removed files
      }
    }
  } else {
    // Check if quality guide exists on disk when invoked without args
    const skillPath = path.resolve(process.cwd(), "data/agent-skills/anti-slop.json");
    if (!fs.existsSync(skillPath)) {
      issues.push({
        ruleId: "R-35",
        category: "code",
        severity: "warning",
        file: "quality-guide",
        pattern: "Panduan standar kualitas desain & kode belum terpasang",
        suggestion: "Pastikan berkas panduan kualitas terpasang di ruang konfigurasi.",
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const score = Math.max(0, 100 - errorCount * 15 - warningCount * 5);
  const passed = errorCount === 0;

  const summary =
    issues.length === 0
      ? `Pemeriksaan kualitas desain & kode lulus 100% (skor ${score}/100, ${filesScanned} sumber diperiksa, nol pelanggaran).`
      : `Pemeriksaan kualitas menemukan ${errorCount} error dan ${warningCount} peringatan pada ${filesScanned} sumber (skor ${score}/100).`;

  return {
    passed,
    score,
    totalIssues: issues.length,
    errorCount,
    warningCount,
    filesScanned,
    summary,
    ...(contrastResult ? { contrastResult } : {}),
    issues: issues.slice(0, 25),
    checklist: [
      "Nol emoji Unicode pada UI, teks, maupun komentar kode",
      "Bebas pola UI generik & placeholder data fiktif",
      "Copywriting natural tanpa klise pemasaran & klaim berlebih",
      "Kontras WCAG AA & kontrol semantik aksesibel keyboard",
      "Layout responsif bebas komponen keluar layar di mobile",
    ],
  };
}
