import React, { useEffect, useMemo, useState } from "react";
import {
  BatteryCharging,
  Check,
  ChevronRight,
  Code2,
  FileCode2,
  Layers,
  Minus,
  Package,
  Plus,
  Search,
  Signal,
  Smartphone,
  Wifi,
} from "lucide-react";
import { cn } from "../lib/utils";
import { isMobileWorkspaceFilePath } from "../utils/projectReset";

export type MobileFramework = "flutter" | "kotlin" | "java" | "mobile";

export interface MobileFileDoc {
  path: string;
  content: string;
  language?: string;
}

interface ParsedCatalogItem {
  id: string;
  name: string;
  subtitle: string;
  price?: number;
}

interface ParsedMobileSummary {
  framework: MobileFramework;
  frameworkLabel: string;
  appTitle: string;
  packageName: string;
  description: string;
  accentHex: string;
  deps: string[];
  screens: string[];
  buttonLabels: string[];
  fieldLabels: string[];
  switchLabels: string[];
  catalogItems: ParsedCatalogItem[];
  isPosLike: boolean;
  totalFiles: number;
}

export function detectMobileFramework(
  filesMap: Record<string, MobileFileDoc>,
  allFilePaths: string[]
): MobileFramework {
  const hasKotlin =
    allFilePaths.some((p) => /\.(kt|kts)$/i.test(p) && !/build\.gradle\.kts$/i.test(p)) ||
    allFilePaths.some((p) => /^.*\.kt$/i.test(p));
  if (hasKotlin) return "kotlin";

  const hasJava = allFilePaths.some((p) => /\.java$/i.test(p));
  if (hasJava) return "java";

  const hasDartOrFlutter =
    allFilePaths.some((p) => p === "pubspec.yaml" || p.endsWith("/pubspec.yaml") || /\.dart$/i.test(p)) ||
    Boolean(filesMap["pubspec.yaml"]);
  if (hasDartOrFlutter) return "flutter";

  if (allFilePaths.some(isMobileWorkspaceFilePath)) return "mobile";
  return "mobile";
}

function formatScreenTitle(filePath: string): string {
  const base = filePath.split("/").pop() || filePath;
  return base
    .replace(/\.(dart|kt|kts|java|swift|xml)$/i, "")
    .replace(/^(activity_|fragment_|screen_|page_)/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function formatRupiah(amount: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.max(0, Math.round(amount)))}`;
}

function parseStringsXml(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  const matches = content.matchAll(
    /<string\s+[^>]*name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/string>/gi
  );
  for (const m of matches) {
    const key = m[1].trim();
    const val = m[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function parseColorsXml(content: string): string | null {
  const priorityKeys = [
    "colorPrimary",
    "primary",
    "colorAccent",
    "accent",
    "seedColor",
    "brandPrimary",
  ];
  for (const key of priorityKeys) {
    const m = content.match(
      new RegExp(`<color\\s+[^>]*name=["']${key}["'][^>]*>\\s*(#[0-9A-Fa-f]{6,8})\\s*</color>`, "i")
    );
    if (m?.[1]) {
      const hex = m[1].slice(-6);
      return `#${hex}`;
    }
  }
  const anyColor = content.match(/<color\b[^>]*>\s*#(?:FF)?([0-9A-Fa-f]{6})\s*<\/color>/i);
  return anyColor?.[1] ? `#${anyColor[1]}` : null;
}

function parseCatalogItemsFromSource(allCode: string, isPosLike: boolean): ParsedCatalogItem[] {
  const items: ParsedCatalogItem[] = [];
  const seenNames = new Set<string>();

  const pushItem = (nameRaw: string, priceRaw?: string | number, subtitle?: string) => {
    const cleanName = nameRaw.replace(/\s+/g, " ").trim();
    if (!cleanName || cleanName.length < 2 || cleanName.length > 42) return;
    if (/^(ok|ya|batal|cancel|simpan|save|hapus|delete|edit|cari|search|home|beranda|profil|settings|pengaturan)$/i.test(cleanName)) {
      return;
    }
    const lower = cleanName.toLowerCase();
    if (seenNames.has(lower)) return;
    seenNames.add(lower);

    let price: number | undefined;
    if (typeof priceRaw === "number" && Number.isFinite(priceRaw) && priceRaw > 0) {
      price = priceRaw;
    } else if (typeof priceRaw === "string") {
      const digits = Number(priceRaw.replace(/[^0-9]/g, ""));
      if (Number.isFinite(digits) && digits > 0) {
        price = digits;
      }
    }
    items.push({
      id: `item-${items.length + 1}`,
      name: cleanName,
      subtitle: subtitle || (price !== undefined ? formatRupiah(price) : "Item aktif"),
      price,
    });
  };

  // Pattern 1: Dart / Kotlin / JSON key-value or constructor pairs: name/title/nama + price/harga
  const namedPairRe =
    /(?:name|nama|title|judul|produk|product)\s*[:=]\s*["']([^"'\n]{2,40})["'][\s\S]{0,120}?(?:price|harga|amount|nominal)\s*[:=]\s*(\d+(?:[._]\d+)*)/gi;
  for (const m of allCode.matchAll(namedPairRe)) {
    pushItem(m[1], Number(m[2].replace(/[._]/g, "")));
    if (items.length >= 8) break;
  }

  // Pattern 2: Kotlin / Java constructor arguments: Foo("Kopi Susu", 18000) or Foo(1, "Nasi Goreng", 25000)
  if (items.length < 4) {
    const ctorRe =
      /(?:new\s+)?[A-Z][A-Za-z0-9_]*\(\s*(?:\d+\s*,\s*)?["']([^"'\n]{2,38})["']\s*,\s*(?:["'][^"'\n]{1,24}["']\s*,\s*)?(\d{3,8})(?:\s*\.0+)?[dfL]?\b/g;
    for (const m of allCode.matchAll(ctorRe)) {
      pushItem(m[1], Number(m[2]));
      if (items.length >= 8) break;
    }
  }

  if (items.length > 0) return items;

  if (isPosLike) {
    return [
      { id: "pos-1", name: "Kopi Susu Aren", subtitle: "Minuman", price: 22000 },
      { id: "pos-2", name: "Matcha Latte", subtitle: "Minuman", price: 26000 },
      { id: "pos-3", name: "Croissant Butter", subtitle: "Roti & Kue", price: 24000 },
      { id: "pos-4", name: "Paket Hemat Pagi", subtitle: "Bundel", price: 38000 },
    ];
  }

  return [
    { id: "gen-1", name: "Ringkasan Utama", subtitle: "Status terhubung" },
    { id: "gen-2", name: "Aktivitas Harian", subtitle: "Siap digunakan" },
    { id: "gen-3", name: "Data Tersinkron", subtitle: "Penyimpanan lokal" },
  ];
}

function extractMobileAppSummary(
  filesMap: Record<string, MobileFileDoc>,
  allFilePaths: string[]
): ParsedMobileSummary {
  const framework = detectMobileFramework(filesMap, allFilePaths);
  const frameworkLabel =
    framework === "flutter"
      ? "Flutter · Dart"
      : framework === "kotlin"
        ? "Kotlin · Android"
        : framework === "java"
          ? "Java · Android"
          : "Android Mobile";

  const allEntries = Object.entries(filesMap);
  const combinedSource = allEntries.map(([, doc]) => doc.content || "").join("\n\n");

  const pubspec =
    filesMap["pubspec.yaml"]?.content ||
    allEntries.find(([p]) => p.endsWith("/pubspec.yaml"))?.[1]?.content ||
    "";
  const manifestXml =
    allEntries.find(([p]) => /AndroidManifest\.xml$/i.test(p))?.[1]?.content || "";
  const stringsXml =
    allEntries.find(([p]) => /values\/strings\.xml$/i.test(p))?.[1]?.content || "";
  const colorsXml =
    allEntries.find(([p]) => /values\/colors\.xml$/i.test(p))?.[1]?.content || "";
  const gradleContent =
    allEntries.find(([p]) => /build\.gradle(\.kts)?$/i.test(p))?.[1]?.content || "";

  const stringsMap = parseStringsXml(stringsXml);

  const pubspecNameMatch = pubspec.match(/^\s*name:\s*([a-zA-Z0-9_-]+)/m);
  const pubspecDescMatch = pubspec.match(/^\s*description:\s*["']?([^"'\n]+)["']?/m);
  const dartTitleMatch = combinedSource.match(/title:\s*['"]([^'"\n]{2,48})['"]/);
  const appBarTitleMatch = combinedSource.match(
    /(?:AppBar|TopAppBar|CenterAlignedTopAppBar|Text)\s*\([\s\S]{0,140}?["']([^'"\n]{2,40})["']/
  );
  const setTitleMatch = combinedSource.match(/setTitle\(\s*["']([^'"\n]{2,44})["']\s*\)/);
  const manifestLabelMatch = manifestXml.match(/android:label=["']([^"'@][^"']*)["']/);
  const pkgMatch =
    gradleContent.match(/(?:applicationId|namespace)\s*[= ]\s*["']([^"']+)["']/) ||
    manifestXml.match(/package=["']([^"']+)["']/) ||
    combinedSource.match(/^\s*package\s+([a-zA-Z0-9_.]+)/m);

  const rawTitle =
    stringsMap.app_name ||
    manifestLabelMatch?.[1] ||
    setTitleMatch?.[1] ||
    dartTitleMatch?.[1] ||
    appBarTitleMatch?.[1] ||
    pubspecNameMatch?.[1] ||
    "Aplikasi Mobile";

  const appTitle = rawTitle
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

  const packageName = pkgMatch?.[1] || (pubspecNameMatch?.[1] ? `app.${pubspecNameMatch[1]}` : "id.clintai.app");

  const hexDartKt = combinedSource.match(/Color\(0xFF([0-9A-Fa-f]{6})\)/i);
  const hexXml = colorsXml ? parseColorsXml(colorsXml) : null;
  const accentHex = hexXml || (hexDartKt?.[1] ? `#${hexDartKt[1]}` : "#D97757");

  const deps: string[] = [];
  if (pubspec) {
    const depLines = pubspec.split("\n");
    let inDeps = false;
    for (const line of depLines) {
      if (/^dependencies:\s*$/.test(line)) {
        inDeps = true;
        continue;
      }
      if (inDeps && /^\S/.test(line)) inDeps = false;
      if (inDeps) {
        const m = line.match(/^\s{2}([a-zA-Z0-9_]+):/);
        if (m && m[1] !== "flutter" && m[1] !== "sdk") deps.push(m[1]);
      }
    }
  }
  if (gradleContent) {
    for (const m of gradleContent.matchAll(
      /(?:implementation|api)\s*(?:\(| )["']([^"':\s]+:[^"':\s]+)/g
    )) {
      const libName = m[1].split(":")[1] || m[1];
      if (!deps.includes(libName)) deps.push(libName);
    }
  }

  const screenFiles = allFilePaths.filter(
    (p) =>
      (/\.(dart|kt|kts|java|swift)$/i.test(p) || /^res\/layout\/.+\.xml$/i.test(p)) &&
      !/(_test\.dart|\.g\.dart|\.freezed\.dart|Test\.(kt|java)|build\.gradle)/i.test(p)
  );
  const prioritizedScreens = [
    ...screenFiles.filter((p) =>
      /(screen|page|view|home|dashboard|kasir|pos|activity_main|fragment)/i.test(p)
    ),
    ...screenFiles.filter(
      (p) =>
        !/(screen|page|view|home|dashboard|kasir|pos|activity_main|fragment)/i.test(p) &&
        /(main\.dart|app\.dart|MainActivity\.(kt|java))/i.test(p)
    ),
    ...screenFiles.filter(
      (p) =>
        !/(screen|page|view|home|dashboard|kasir|pos|activity_main|fragment|main\.dart|app\.dart|MainActivity\.(kt|java))/i.test(
          p
        )
    ),
  ].slice(0, 8);

  // Extract interactive labels from Flutter / Compose / XML / Java
  const buttonLabels: string[] = [];
  for (const m of combinedSource.matchAll(
    /(?:ElevatedButton|FilledButton|OutlinedButton|Button|MaterialButton)[\s\S]{0,160}?(?:Text\(|text\s*=\s*|android:text=)["']([^"'@\n]{2,28})["']/gi
  )) {
    const lbl = m[1].trim();
    if (lbl && !buttonLabels.includes(lbl)) buttonLabels.push(lbl);
    if (buttonLabels.length >= 4) break;
  }

  const fieldLabels: string[] = [];
  for (const m of combinedSource.matchAll(
    /(?:hintText|labelText|placeholder|android:hint)\s*[:=]\s*(?:Text\(\s*)?["']([^"'@\n]{2,32})["']/gi
  )) {
    const lbl = m[1].trim();
    if (lbl && !fieldLabels.includes(lbl)) fieldLabels.push(lbl);
    if (fieldLabels.length >= 3) break;
  }

  const switchLabels: string[] = [];
  for (const m of combinedSource.matchAll(
    /(?:SwitchListTile|CheckboxListTile|Switch|CheckBox)[\s\S]{0,140}?(?:title:\s*Text\(|android:text=)["']([^"'@\n]{2,36})["']/gi
  )) {
    const lbl = m[1].trim();
    if (lbl && !switchLabels.includes(lbl)) switchLabels.push(lbl);
    if (switchLabels.length >= 3) break;
  }

  const isPosLike = /\b(kasir|pos|point\s*of\s*sale|keranjang|cart|checkout|pembayaran|struk|stok|produk|menu|harga|rupiah|total)\b/i.test(
    `${appTitle} ${combinedSource}`
  );

  const catalogItems = parseCatalogItemsFromSource(combinedSource, isPosLike);

  const description =
    pubspecDescMatch?.[1]?.trim() ||
    (framework === "kotlin"
      ? "Aplikasi Android Kotlin dengan arsitektur modern."
      : framework === "java"
        ? "Aplikasi Android Java native terstruktur."
        : "Aplikasi mobile Flutter multi-layar.");

  return {
    framework,
    frameworkLabel,
    appTitle,
    packageName,
    description,
    accentHex,
    deps: deps.slice(0, 8),
    screens: prioritizedScreens,
    buttonLabels,
    fieldLabels,
    switchLabels,
    catalogItems,
    isPosLike,
    totalFiles: allFilePaths.length,
  };
}

export const PhoneDeviceFrame: React.FC<{
  children: React.ReactNode;
  darkScreen?: boolean;
  className?: string;
}> = ({ children, darkScreen = false, className }) => {
  return (
    <div
      className={cn(
        "relative mx-auto flex flex-col w-[332px] sm:w-[366px] max-w-full h-[min(100%,710px)] min-h-[520px] rounded-[42px] p-[9px] bg-gradient-to-b from-[#2A2926] via-[#1C1B19] to-[#121110] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.12)_inset] select-none shrink-0",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -left-[3px] top-24 w-[3px] h-8 rounded-l bg-[#33322E]"
      />
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -left-[3px] top-36 w-[3px] h-12 rounded-l bg-[#33322E]"
      />
      <span
        aria-hidden="true"
        className="hidden sm:block absolute -right-[3px] top-28 w-[3px] h-14 rounded-r bg-[#33322E]"
      />

      <div
        className={cn(
          "flex-1 flex flex-col min-h-0 w-full rounded-[34px] overflow-hidden border border-black/30",
          darkScreen ? "bg-[#161514] text-[#ECEAE4]" : "bg-white text-[#1F1E1C]"
        )}
      >
        {/* Status Bar */}
        <div
          className={cn(
            "relative flex items-center justify-between px-6 pt-2.5 pb-2 text-[11px] font-semibold tracking-tight shrink-0",
            darkScreen ? "bg-[#161514] text-[#ECEAE4]" : "bg-white text-[#1F1E1C]"
          )}
        >
          <span className="tabular-nums">09:41</span>
          <div
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 top-2 w-[92px] h-[22px] rounded-full bg-[#0D0D0C] flex items-center justify-end pr-2.5 shadow-inner"
          >
            <span className="w-2 h-2 rounded-full bg-[#1E293B] ring-1 ring-white/10" />
          </div>
          <div className="flex items-center gap-1.5">
            <Signal className="w-3 h-3" />
            <Wifi className="w-3 h-3" />
            <BatteryCharging className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Viewport */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </div>

        {/* Home Indicator */}
        <div
          className={cn(
            "h-5 flex items-center justify-center shrink-0",
            darkScreen ? "bg-[#161514]" : "bg-white"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "w-28 h-1 rounded-full",
              darkScreen ? "bg-white/25" : "bg-black/20"
            )}
          />
        </div>
      </div>
    </div>
  );
};

export const MobilePhoneSimulator: React.FC<{
  filesMap: Record<string, MobileFileDoc>;
  allFilePaths: string[];
  theme: "light" | "dark";
  onSelectFile?: (path: string) => void;
}> = ({ filesMap, allFilePaths, theme, onSelectFile }) => {
  const info = useMemo(
    () => extractMobileAppSummary(filesMap, allFilePaths),
    [filesMap, allFilePaths]
  );

  const [bottomTab, setBottomTab] = useState<"home" | "activity" | "files">("home");
  const [activeScreenIdx, setActiveScreenIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [toggleStates, setToggleStates] = useState<Record<string, boolean>>({});
  const [customNote, setCustomNote] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [historyEntries, setHistoryEntries] = useState<
    Array<{ id: string; label: string; detail: string }>
  >([]);

  useEffect(() => {
    setActiveScreenIdx(0);
  }, [info.screens.length]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const isDark = theme === "dark";
  const selectedScreen =
    info.screens[Math.min(activeScreenIdx, Math.max(0, info.screens.length - 1))];

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return info.catalogItems;
    return info.catalogItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
    );
  }, [info.catalogItems, searchQuery]);

  const cartSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const item of info.catalogItems) {
      const qty = quantities[item.id] || 0;
      if (qty > 0) {
        count += qty;
        total += qty * (item.price || 0);
      }
    }
    return { count, total };
  }, [info.catalogItems, quantities]);

  const handleAdjustQty = (id: string, delta: number) => {
    setQuantities((prev) => {
      const nextVal = Math.max(0, (prev[id] || 0) + delta);
      return { ...prev, [id]: nextVal };
    });
  };

  const handlePrimaryAction = () => {
    if (info.isPosLike) {
      if (cartSummary.count === 0) {
        setToastMessage("Pilih minimal 1 item untuk membuat transaksi.");
        return;
      }
      const label = `Transaksi #${historyEntries.length + 1} (${cartSummary.count} item)`;
      const detail = cartSummary.total > 0 ? formatRupiah(cartSummary.total) : "Selesai";
      setHistoryEntries((prev) => [
        { id: `trx-${Date.now()}`, label, detail },
        ...prev,
      ]);
      setQuantities({});
      setToastMessage(`Pembayaran berhasil: ${detail}`);
      return;
    }

    if (customNote.trim()) {
      setHistoryEntries((prev) => [
        {
          id: `note-${Date.now()}`,
          label: customNote.trim(),
          detail: "Tersimpan",
        },
        ...prev,
      ]);
      setCustomNote("");
      setToastMessage("Data baru ditambahkan ke daftar.");
      return;
    }

    const actionLabel = info.buttonLabels[0] || "Aksi Utama";
    setHistoryEntries((prev) => [
      {
        id: `act-${Date.now()}`,
        label: actionLabel,
        detail: selectedScreen ? formatScreenTitle(selectedScreen) : "Aktif",
      },
      ...prev,
    ]);
    setToastMessage(`${actionLabel} dijalankan.`);
  };

  const primaryActionText = info.isPosLike
    ? cartSummary.count > 0
      ? `Bayar · ${formatRupiah(cartSummary.total)}`
      : info.buttonLabels[0] || "Proses Transaksi"
    : info.buttonLabels[0] || "Simpan Aksi";

  return (
    <div
      className={cn(
        "flex-1 min-h-0 flex flex-col relative select-text",
        isDark ? "bg-[#161514] text-[#ECEAE4]" : "bg-[#FAF9F6] text-[#1F1E1C]"
      )}
    >
      {/* Top App Bar */}
      <div
        className={cn(
          "px-4 pt-2 pb-3 border-b shrink-0",
          isDark
            ? "bg-[#1E1D1B] border-white/10"
            : "bg-white border-black/[0.08]"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold leading-snug truncate">
              {info.appTitle}
            </div>
            <div className="text-[11px] opacity-65 truncate">
              {info.frameworkLabel} · {info.totalFiles} berkas
            </div>
          </div>
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: info.accentHex }}
          >
            <Smartphone className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Scrollable Screen Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
        {bottomTab === "home" && (
          <>
            {info.screens.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {info.screens.map((scr, idx) => {
                  const active = idx === activeScreenIdx;
                  return (
                    <button
                      key={scr}
                      type="button"
                      onClick={() => setActiveScreenIdx(idx)}
                      className={cn(
                        "px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors border shrink-0",
                        active
                          ? "text-white border-transparent"
                          : isDark
                            ? "bg-white/[0.04] border-white/10 text-white/75 hover:bg-white/[0.08]"
                            : "bg-white border-black/10 text-[#4B4944] hover:bg-black/[0.03]"
                      )}
                      style={active ? { backgroundColor: info.accentHex } : undefined}
                    >
                      {formatScreenTitle(scr)}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Search / Quick Input */}
            <div
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs",
                isDark
                  ? "bg-[#22211F] border-white/10"
                  : "bg-white border-black/10"
              )}
            >
              <Search className="w-3.5 h-3.5 opacity-55 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={info.fieldLabels[0] || "Cari item atau fitur..."}
                className="w-full bg-transparent outline-none text-[12px] placeholder:opacity-55"
              />
            </div>

            {/* Interactive Screen Preview Card */}
            {selectedScreen && (
              <div
                className={cn(
                  "rounded-2xl border p-3 flex items-center justify-between gap-2",
                  isDark
                    ? "bg-[#22211F] border-white/10"
                    : "bg-white border-black/[0.08]"
                )}
              >
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold truncate">
                    {formatScreenTitle(selectedScreen)}
                  </div>
                  <div className="text-[10.5px] opacity-65 truncate">
                    {selectedScreen}
                  </div>
                </div>
                {onSelectFile && (
                  <button
                    type="button"
                    onClick={() => onSelectFile(selectedScreen)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium shrink-0 text-white"
                    style={{ backgroundColor: info.accentHex }}
                  >
                    <Code2 className="w-3 h-3" />
                    <span>Kode</span>
                  </button>
                )}
              </div>
            )}

            {/* Interactive Item / Catalog / Task List */}
            <div
              className={cn(
                "rounded-2xl border divide-y",
                isDark
                  ? "bg-[#22211F] border-white/10 divide-white/10"
                  : "bg-white border-black/[0.08] divide-black/[0.06]"
              )}
            >
              {filteredItems.map((item) => {
                const qty = quantities[item.id] || 0;
                const checked = Boolean(checkedIds[item.id]);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div
                        className={cn(
                          "text-[12.5px] font-medium truncate",
                          !info.isPosLike && checked && "line-through opacity-55"
                        )}
                      >
                        {item.name}
                      </div>
                      <div className="text-[11px] opacity-65 tabular-nums truncate">
                        {item.price !== undefined ? formatRupiah(item.price) : item.subtitle}
                      </div>
                    </div>

                    {info.isPosLike || item.price !== undefined ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAdjustQty(item.id, -1)}
                          aria-label={`Kurangi ${item.name}`}
                          className={cn(
                            "w-7 h-7 rounded-lg flex items-center justify-center border transition-colors",
                            isDark
                              ? "border-white/15 hover:bg-white/10"
                              : "border-black/15 hover:bg-black/5"
                          )}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-semibold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAdjustQty(item.id, 1)}
                          aria-label={`Tambah ${item.name}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-white transition-opacity hover:opacity-90"
                          style={{ backgroundColor: info.accentHex }}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setCheckedIds((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        aria-label={`Tandai ${item.name}`}
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 transition-colors",
                          checked
                            ? "text-white border-transparent"
                            : isDark
                              ? "border-white/20"
                              : "border-black/20"
                        )}
                        style={checked ? { backgroundColor: info.accentHex } : undefined}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {!info.isPosLike && (
              <div
                className={cn(
                  "rounded-2xl border p-2.5 flex items-center gap-2",
                  isDark
                    ? "bg-[#22211F] border-white/10"
                    : "bg-white border-black/[0.08]"
                )}
              >
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder={info.fieldLabels[1] || "Uji input data baru..."}
                  className="flex-1 min-w-0 bg-transparent outline-none text-xs px-1"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95 active:scale-[0.99]"
              style={{ backgroundColor: info.accentHex }}
            >
              {primaryActionText}
            </button>
          </>
        )}

        {bottomTab === "activity" && (
          <div className="space-y-3">
            <div
              className={cn(
                "rounded-2xl border p-3 space-y-2.5",
                isDark
                  ? "bg-[#22211F] border-white/10"
                  : "bg-white border-black/[0.08]"
              )}
            >
              <div className="text-xs font-semibold">Kontrol Fitur Terdeteksi</div>
              {(info.switchLabels.length > 0
                ? info.switchLabels
                : ["Mode Sinkron Otomatis", "Notifikasi Transaksi"]
              ).map((lbl) => {
                const active = toggleStates[lbl] ?? true;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setToggleStates((prev) => ({ ...prev, [lbl]: !active }))
                    }
                    className="w-full flex items-center justify-between gap-2 py-1 text-left"
                  >
                    <span className="text-xs truncate">{lbl}</span>
                    <span
                      className={cn(
                        "w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0",
                        active ? "justify-end" : "justify-start bg-black/20 dark:bg-white/20"
                      )}
                      style={active ? { backgroundColor: info.accentHex } : undefined}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className={cn(
                "rounded-2xl border p-3 space-y-2",
                isDark
                  ? "bg-[#22211F] border-white/10"
                  : "bg-white border-black/[0.08]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Riwayat Uji Simulasi</span>
                <span className="text-[11px] opacity-65 tabular-nums">
                  {historyEntries.length} catatan
                </span>
              </div>
              {historyEntries.length === 0 ? (
                <p className="text-[11.5px] opacity-65 leading-relaxed">
                  Tekan tombol aksi atau tambah transaksi di tab Beranda untuk melihat respons aplikasi secara langsung.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {historyEntries.slice(0, 6).map((h) => (
                    <div
                      key={h.id}
                      className={cn(
                        "flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs",
                        isDark ? "bg-white/[0.04]" : "bg-black/[0.03]"
                      )}
                    >
                      <span className="truncate font-medium">{h.label}</span>
                      <span className="text-[11px] opacity-75 tabular-nums shrink-0">
                        {h.detail}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {bottomTab === "files" && (
          <div className="space-y-3">
            <div
              className={cn(
                "rounded-2xl border p-3 space-y-1.5",
                isDark
                  ? "bg-[#22211F] border-white/10"
                  : "bg-white border-black/[0.08]"
              )}
            >
              <div className="text-xs font-semibold">{info.appTitle}</div>
              <div className="text-[11px] opacity-70 font-mono truncate">
                {info.packageName}
              </div>
              <p className="text-[11.5px] opacity-75 leading-relaxed pt-0.5">
                {info.description}
              </p>
            </div>

            {info.deps.length > 0 && (
              <div
                className={cn(
                  "rounded-2xl border p-3 space-y-2",
                  isDark
                    ? "bg-[#22211F] border-white/10"
                    : "bg-white border-black/[0.08]"
                )}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <Package className="w-3.5 h-3.5 opacity-70" />
                  <span>Paket & Dependensi</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {info.deps.map((dep) => (
                    <span
                      key={dep}
                      className="text-[11px] opacity-80 font-mono after:content-[','] last:after:content-['']"
                    >
                      {dep}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div
              className={cn(
                "rounded-2xl border p-2.5 space-y-1",
                isDark
                  ? "bg-[#22211F] border-white/10"
                  : "bg-white border-black/[0.08]"
              )}
            >
              <div className="flex items-center gap-1.5 px-1 py-1 text-[11px] font-semibold opacity-75">
                <Layers className="w-3.5 h-3.5" />
                <span>Berkas Sumber ({allFilePaths.length})</span>
              </div>
              {allFilePaths.slice(0, 14).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onSelectFile?.(p)}
                  className={cn(
                    "w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-[11.5px] transition-colors",
                    isDark ? "hover:bg-white/[0.06]" : "hover:bg-black/[0.04]"
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileCode2
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: info.accentHex }}
                    />
                    <span className="truncate font-mono">{p}</span>
                  </span>
                  <ChevronRight className="w-3 h-3 opacity-45 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Snackbar / Toast inside Phone */}
      {toastMessage && (
        <div className="pointer-events-none absolute bottom-16 inset-x-3 z-20 flex justify-center">
          <div className="px-3 py-2 rounded-xl bg-[#1F1E1C] text-white text-[11px] font-medium shadow-lg border border-white/10 max-w-full truncate">
            {toastMessage}
          </div>
        </div>
      )}

      {/* Bottom Tab Navigation inside Phone */}
      <div
        className={cn(
          "grid grid-cols-3 border-t shrink-0",
          isDark
            ? "bg-[#1E1D1B] border-white/10"
            : "bg-white border-black/[0.08]"
        )}
      >
        {(
          [
            { id: "home", label: "Beranda", icon: Smartphone },
            { id: "activity", label: "Simulasi", icon: Layers },
            { id: "files", label: "Berkas", icon: Code2 },
          ] as const
        ).map((tab) => {
          const active = bottomTab === tab.id;
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBottomTab(tab.id)}
              className={cn(
                "flex flex-col items-center justify-center py-2 text-[10.5px] font-medium transition-colors",
                active ? "opacity-100" : "opacity-55 hover:opacity-85"
              )}
              style={active ? { color: info.accentHex } : undefined}
            >
              <IconComp className="w-4 h-4 mb-0.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
