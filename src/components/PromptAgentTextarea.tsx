import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronDown, ChevronUp } from "lucide-react";

export type PromptAgentId = "qwen" | "gemini" | "meta";
export type PromptAppType = "Web App" | "Mobile App";

export interface PromptAgentOption {
  id: PromptAgentId;
  name: string;
  modelId: string;
  description: string;
  icon: React.ReactNode;
}

export const GEMINI_VARIANT_OPTIONS = [
  {
    id: "gemini",
    label: "Gemini Otomatis",
    description: "Hydrogen untuk bangun proyek, Flash Lite untuk chat cepat",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    description: "Penalaran mendalam & arsitektur kode lengkap",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite",
    description: "Respons cepat, hemat, dan multimodal",
  },
] as const;

export const QwenIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <span className={`inline-flex items-center justify-center overflow-hidden rounded-full shrink-0 ${className}`}>
    <img
      src="/assets/aistudio/qwen_140b7d8b.jpg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className="h-full w-full object-cover select-none"
    />
  </span>
);

export const GeminiIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <span
    className={`inline-flex items-center justify-center overflow-hidden rounded-full bg-white shrink-0 ${className}`}
  >
    <img
      src="/assets/aistudio/gemini_ee522449.jpg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className="h-full w-full object-contain scale-[1.46] select-none"
    />
  </span>
);

export const MetaIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <span
    className={`inline-flex items-center justify-center overflow-hidden rounded-full bg-white shrink-0 ${className}`}
  >
    <img
      src="/assets/aistudio/meta_83a35dac.jpg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className="h-full w-full object-cover scale-[1.08] select-none"
    />
  </span>
);

export const PROMPT_AGENTS: PromptAgentOption[] = [
  {
    id: "qwen",
    name: "Qwen",
    modelId: "qwen",
    description: "Serbaguna untuk analisis & pemrograman",
    icon: <QwenIcon className="size-5" />,
  },
  {
    id: "gemini",
    name: "Gemini",
    modelId: "gemini",
    description: "Multimodal, cepat, dan penalaran kode",
    icon: <GeminiIcon className="size-5" />,
  },
  {
    id: "meta",
    name: "Meta",
    modelId: "meta",
    description: "Konteks panjang & reasoning terarah",
    icon: <MetaIcon className="size-5" />,
  },
];

export function getAgentByModelId(modelId: string): PromptAgentOption {
  const lower = (modelId || "").toLowerCase();
  if (lower === "gemini" || lower.includes("gemini") || lower.includes("hydrogen")) {
    return PROMPT_AGENTS[1];
  }
  if (lower === "meta" || lower.includes("meta") || lower.includes("muse") || lower.includes("llama")) {
    return PROMPT_AGENTS[2];
  }
  if (lower === "qwen" || lower.includes("qwen")) {
    return PROMPT_AGENTS[0];
  }
  return PROMPT_AGENTS[1];
}

export function getSelectedModelDisplayLabel(modelId?: string): string {
  const lower = (modelId || "").trim().toLowerCase();
  const geminiVariant = GEMINI_VARIANT_OPTIONS.find((v) => v.id === lower);
  if (geminiVariant) return geminiVariant.label;
  return getAgentByModelId(lower).name;
}

const APP_TYPE_ORDER: PromptAppType[] = ["Web App", "Mobile App"];

export interface PromptAgentTextareaProps {
  value: string;
  onChange: (next: string) => void;
  appType?: PromptAppType;
  onChangeAppType?: (next: PromptAppType) => void;
  selectedModel?: string;
  onSelectModel?: (modelId: string) => void;
  onSubmit: (payload: {
    message: string;
    agent: PromptAgentOption;
    appType: PromptAppType;
  }) => void;
  isDark?: boolean;
  placeholder?: string;
  className?: string;
}

export const PromptAgentTextarea: React.FC<PromptAgentTextareaProps> = ({
  value,
  onChange,
  appType: controlledAppType,
  onChangeAppType,
  selectedModel: controlledModel,
  onSelectModel,
  onSubmit,
  isDark = false,
  placeholder = "Bangun web app, aplikasi mobile Flutter/Kotlin/Java, atau tulis tugas...",
  className = "",
}) => {
  const [internalModel, setInternalModel] = useState<string>(
    () => controlledModel || "gemini"
  );
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [internalAppType, setInternalAppType] = useState<PromptAppType>("Web App");
  const containerRef = useRef<HTMLDivElement>(null);

  const activeModelId = controlledModel || internalModel;
  const selectedAgent = getAgentByModelId(activeModelId);
  const appType = controlledAppType ?? internalAppType;

  useEffect(() => {
    const onOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutsideClick);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutsideClick);
      window.removeEventListener("keydown", onEsc);
    };
  }, []);

  const cycleAppType = () => {
    const idx = APP_TYPE_ORDER.indexOf(appType);
    const next = APP_TYPE_ORDER[(idx + 1) % APP_TYPE_ORDER.length];
    if (onChangeAppType) {
      onChangeAppType(next);
    } else {
      setInternalAppType(next);
    }
  };

  const handleChooseModelId = (modelId: string) => {
    if (onSelectModel) {
      onSelectModel(modelId);
    } else {
      setInternalModel(modelId);
    }
    setIsMenuOpen(false);
  };

  const triggerSubmit = () => {
    onSubmit({
      message: value,
      agent: { ...selectedAgent, modelId: activeModelId },
      appType,
    });
  };

  const normalizedActiveModel = activeModelId.toLowerCase();

  return (
    <div
      ref={containerRef}
      className={`flex w-full flex-col items-center justify-center antialiased select-none ${className}`}
    >
      <div className="relative z-20 w-full">
        <LayoutGroup>
          <AnimatePresence>
            {isMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                role="listbox"
                aria-label="Pilih model AI"
                className={`absolute bottom-full left-0 mb-2.5 z-40 w-[min(320px,calc(100vw-2rem))] origin-bottom-left rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C]/98 text-[#ECEAE4]"
                    : "border-[#E4E1D8] bg-[#FFFFFF]/98 text-[#1F1E1C]"
                }`}
              >
                <div
                  className={`px-2.5 py-1.5 text-[11px] font-medium ${
                    isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                  }`}
                >
                  Pilih Model AI
                </div>

                <div className="space-y-0.5">
                  {PROMPT_AGENTS.map((agent) => {
                    const active = selectedAgent.id === agent.id;
                    return (
                      <div key={agent.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleChooseModelId(agent.modelId)}
                          className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? isDark
                                ? "bg-[#2D2B28] text-[#ECEAE4]"
                                : "bg-[#F6F3EC] text-[#1F1E1C]"
                              : isDark
                                ? "text-[#C5C2B8] hover:bg-white/[0.05] hover:text-[#ECEAE4]"
                                : "text-[#4A4741] hover:bg-[#FAF9F5] hover:text-[#1F1E1C]"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {agent.icon}
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium leading-tight">
                                {agent.name}
                              </div>
                              <div
                                className={`text-[11px] truncate ${
                                  isDark ? "text-[#9E9C95]" : "text-[#6E6B63]"
                                }`}
                              >
                                {agent.description}
                              </div>
                            </div>
                          </div>
                          {active && (
                            <Check
                              className={`size-3.5 shrink-0 ${
                                isDark ? "text-[#D97757]" : "text-[#C25A38]"
                              }`}
                            />
                          )}
                        </button>

                        {agent.id === "gemini" && (
                          <div
                            className={`mt-0.5 mb-1 ml-3 pl-2.5 border-l space-y-0.5 ${
                              isDark ? "border-[#383632]" : "border-[#E4E1D8]"
                            }`}
                          >
                            {GEMINI_VARIANT_OPTIONS.map((variant) => {
                              const isVariantActive =
                                normalizedActiveModel === variant.id;
                              return (
                                <button
                                  key={variant.id}
                                  type="button"
                                  role="option"
                                  aria-selected={isVariantActive}
                                  onClick={() => handleChooseModelId(variant.id)}
                                  className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                                    isVariantActive
                                      ? isDark
                                        ? "bg-[#D97757]/16 text-[#D97757]"
                                        : "bg-[#C25A38]/10 text-[#C25A38]"
                                      : isDark
                                        ? "text-[#B6B4AC] hover:bg-white/[0.04]"
                                        : "text-[#5E5B54] hover:bg-[#FAF9F5]"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-[12px] font-medium leading-tight truncate">
                                      {variant.label}
                                    </div>
                                    <div
                                      className={`text-[10.5px] truncate ${
                                        isDark ? "text-[#8E8C85]" : "text-[#7A766D]"
                                      }`}
                                    >
                                      {variant.description}
                                    </div>
                                  </div>
                                  {isVariantActive && (
                                    <Check className="size-3 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            layout
            className={`rounded-[28px] border p-4 transition-all sm:rounded-[34px] sm:p-5 ${
              isDark
                ? "border-[#3E3E3A] bg-[#242320] text-[#ECEAE4] shadow-[0_32px_72px_rgba(0,0,0,0.45)]"
                : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] shadow-[0_24px_60px_rgba(31,30,28,0.09)]"
            }`}
          >
            <div className="flex items-start gap-3 sm:gap-3.5">
              <motion.button
                type="button"
                layoutId={`landing-agent-${selectedAgent.id}`}
                onClick={() => setIsMenuOpen((prev) => !prev)}
                aria-expanded={isMenuOpen}
                aria-label={`Model aktif: ${getSelectedModelDisplayLabel(activeModelId)}. Klik untuk mengganti`}
                title={`Model aktif: ${getSelectedModelDisplayLabel(activeModelId)}`}
                className={`mt-0.5 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#2D2B28] hover:border-[#D97757]"
                    : "border-[#E4E1D8] bg-[#FFFFFF] hover:border-[#C25A38]"
                }`}
              >
                {selectedAgent.icon}
              </motion.button>

              <div className="flex min-h-[72px] flex-1 flex-col">
                <label htmlFor="landing-hero-prompt" className="sr-only">
                  Instruksi untuk Clint AI
                </label>
                <textarea
                  id="landing-hero-prompt"
                  rows={2}
                  placeholder={placeholder}
                  value={value}
                  onChange={(e) => onChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      triggerSubmit();
                    }
                  }}
                  className={`w-full resize-none border-none bg-transparent pt-1 text-[16px] font-normal leading-[1.55] outline-none sm:text-[18px] ${
                    isDark
                      ? "text-[#ECEAE4] placeholder:text-[#7E7B73]"
                      : "text-[#151515] placeholder:text-[#8E8A80]"
                  }`}
                />
              </div>
            </div>

            <div className="mt-5 flex w-full items-center justify-between gap-3 sm:mt-6">
              <motion.button
                type="button"
                onClick={cycleAppType}
                aria-label={`Jenis proyek: ${appType}. Klik untuk mengganti`}
                className={`inline-flex h-9 sm:h-10 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full border px-3.5 sm:px-4 transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1A1917] hover:border-[#D97757] hover:bg-[#2E2D2A]"
                    : "border-[#E4E1D8] bg-[#FAF9F5] hover:border-[#C25A38] hover:bg-[#EFECE6]"
                }`}
              >
                <div className="relative flex h-5 items-center overflow-hidden">
                  <AnimatedText
                    text={appType}
                    className={`text-[13.5px] sm:text-[14px] font-medium leading-none whitespace-nowrap ${
                      isDark ? "text-[#ECEAE4]" : "text-[#1F1E1C]"
                    }`}
                  />
                </div>

                <motion.div
                  layout
                  transition={{
                    type: "spring",
                    stiffness: 260,
                    damping: 26,
                  }}
                  className={`flex flex-col -space-y-1 ${
                    isDark ? "text-[#9E9C95]" : "text-[#78746B]"
                  }`}
                >
                  <ChevronUp size={12} strokeWidth={2.75} aria-hidden="true" />
                  <ChevronDown size={12} strokeWidth={2.75} aria-hidden="true" />
                </motion.div>
              </motion.button>

              <button
                type="button"
                title="Kirim ke workspace"
                aria-label="Kirim instruksi ke workspace"
                onClick={triggerSubmit}
                className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white shadow-sm transition-all hover:scale-105 active:scale-90 sm:size-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757] ${
                  isDark
                    ? "bg-[#D97757] hover:bg-[#C25A38]"
                    : "bg-[#C25A38] hover:bg-[#AE4D2D]"
                }`}
              >
                <ArrowRight size={19} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </LayoutGroup>
      </div>
    </div>
  );
};

export function AnimatedText({
  text,
  className,
  delayStep = 0.014,
}: {
  text: string;
  className?: string;
  delayStep?: number;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const chars = text.split("");

  if (reduceMotion) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className} style={{ display: "inline-flex" }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} style={{ display: "inline-flex" }}>
          {chars.map((char, i) => (
            <motion.span
              key={`${text}-${i}`}
              initial={{
                y: 10,
                opacity: 0,
                scale: 0.5,
                filter: "blur(2px)",
              }}
              animate={{
                y: 0,
                opacity: 1,
                scale: 1,
                filter: "blur(0px)",
              }}
              exit={{
                y: -10,
                opacity: 0,
                scale: 0.5,
                filter: "blur(2px)",
              }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 16,
                mass: 1.2,
                delay: i * delayStep,
              }}
              style={{
                display: "inline-block",
                whiteSpace: char === " " ? "pre" : undefined,
                willChange: "transform",
              }}
            >
              {char}
            </motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export default PromptAgentTextarea;
