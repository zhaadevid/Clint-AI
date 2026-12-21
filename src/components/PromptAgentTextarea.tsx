import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ChevronDown, ChevronUp, Lock } from "lucide-react";
import deepseekLogoSrc from "../assets/images/deepseek_logo_icon_1797845752829.jpg";
import glmLogoSrc from "../assets/images/glm_logo_icon_1797845752090.jpg";
import { isPlanModelId } from "../utils/storage";

export type PromptAgentId = "qwen" | "gemini" | "meta" | "deepseek" | "glm";
export type PromptAppType = "Web App" | "Mobile App";

export interface PromptAgentOption {
  id: PromptAgentId;
  name: string;
  modelId: string;
  description: string;
  planRequired: boolean;
  icon: React.ReactNode;
}

export const QwenIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <span className={`inline-flex items-center justify-center overflow-hidden rounded-full shrink-0 ${className}`}>
    <img
      src="/assets/aistudio/qwen_140b7d8b.jpg"
      alt=""
      aria-hidden="true"
      draggable={false}
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover select-none"
    />
  </span>
);

export const GeminiIcon: React.FC<{ className?: string; locked?: boolean }> = ({
  className = "size-5",
  locked = false,
}) => (
  <span
    className={`relative inline-flex items-center justify-center overflow-hidden rounded-full bg-white shrink-0 ${className}`}
  >
    <img
      src="/assets/aistudio/gemini_ee522449.jpg"
      alt=""
      aria-hidden="true"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`h-full w-full object-contain scale-[1.46] select-none transition-opacity ${
        locked ? "opacity-65" : ""
      }`}
    />
    {locked && (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <Lock
          className="size-2.5 text-black drop-shadow-[0_0_2px_rgba(255,255,255,0.95)]"
          strokeWidth={2.75}
        />
      </span>
    )}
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
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover scale-[1.08] select-none"
    />
  </span>
);

export const DeepSeekIcon: React.FC<{ className?: string; locked?: boolean }> = ({
  className = "size-5",
  locked = false,
}) => (
  <span
    className={`relative inline-flex items-center justify-center overflow-hidden rounded-full bg-white shrink-0 ${className}`}
  >
    <img
      src={deepseekLogoSrc}
      alt=""
      aria-hidden="true"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`h-full w-full object-cover scale-[1.18] select-none transition-opacity ${
        locked ? "opacity-65" : ""
      }`}
    />
    {locked && (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <Lock
          className="size-2.5 text-black drop-shadow-[0_0_2px_rgba(255,255,255,0.95)]"
          strokeWidth={2.75}
        />
      </span>
    )}
  </span>
);

export const GlmIcon: React.FC<{ className?: string; locked?: boolean }> = ({
  className = "size-5",
  locked = false,
}) => (
  <span
    className={`relative inline-flex items-center justify-center overflow-hidden rounded-full bg-white shrink-0 ${className}`}
  >
    <img
      src={glmLogoSrc}
      alt=""
      aria-hidden="true"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`h-full w-full object-cover scale-[1.2] select-none transition-opacity ${
        locked ? "opacity-65" : ""
      }`}
    />
    {locked && (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <Lock
          className="size-2.5 text-black drop-shadow-[0_0_2px_rgba(255,255,255,0.95)]"
          strokeWidth={2.75}
        />
      </span>
    )}
  </span>
);

function renderAgentIcon(agentId: PromptAgentId, locked: boolean, className = "size-4") {
  switch (agentId) {
    case "gemini":
      return <GeminiIcon className={className} locked={locked} />;
    case "meta":
      return <MetaIcon className={className} />;
    case "deepseek":
      return <DeepSeekIcon className={className} locked={locked} />;
    case "glm":
      return <GlmIcon className={className} locked={locked} />;
    case "qwen":
    default:
      return <QwenIcon className={className} />;
  }
}

export const PROMPT_AGENTS: PromptAgentOption[] = [
  {
    id: "qwen",
    name: "Qwen",
    modelId: "qwen",
    description: "Qwen",
    planRequired: false,
    icon: <QwenIcon className="size-4" />,
  },
  {
    id: "gemini",
    name: "Gemini",
    modelId: "gemini",
    description: "Gemini",
    planRequired: true,
    icon: <GeminiIcon className="size-4" />,
  },
  {
    id: "meta",
    name: "Meta",
    modelId: "meta",
    description: "Meta",
    planRequired: false,
    icon: <MetaIcon className="size-4" />,
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    modelId: "deepseek",
    description: "DeepSeek",
    planRequired: true,
    icon: <DeepSeekIcon className="size-4" />,
  },
  {
    id: "glm",
    name: "GLM",
    modelId: "glm",
    description: "GLM",
    planRequired: true,
    icon: <GlmIcon className="size-4" />,
  },
];

export function getAgentByModelId(modelId: string): PromptAgentOption {
  const lower = (modelId || "").toLowerCase();
  if (lower === "deepseek" || lower.includes("deepseek")) {
    return PROMPT_AGENTS[3];
  }
  if (lower === "glm" || lower.includes("glm") || lower.includes("z-ai/")) {
    return PROMPT_AGENTS[4];
  }
  if (
    lower === "gemini" ||
    lower.includes("gemini") ||
    lower.includes("helium") ||
    lower.includes("hydrogen")
  ) {
    return PROMPT_AGENTS[1];
  }
  if (lower === "meta" || lower.includes("meta") || lower.includes("muse") || lower.includes("llama")) {
    return PROMPT_AGENTS[2];
  }
  if (lower === "qwen" || lower.includes("qwen")) {
    return PROMPT_AGENTS[0];
  }
  return PROMPT_AGENTS[0];
}

export function getSelectedModelDisplayLabel(modelId?: string): string {
  return getAgentByModelId(modelId || "").name;
}

export interface HorizontalModelSwitcherProps {
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  geminiLocked?: boolean;
  onRequireUpgrade?: () => void;
  variant?: "landing" | "workspace";
  isDark?: boolean;
  disabled?: boolean;
  layoutNamespace?: string;
}

export const HorizontalModelSwitcher: React.FC<HorizontalModelSwitcherProps> = ({
  selectedModel,
  onSelectModel,
  geminiLocked = true,
  onRequireUpgrade,
  variant = "workspace",
  isDark = false,
  disabled = false,
  layoutNamespace = "model-tab",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const rawAgent = getAgentByModelId(selectedModel);
  const activeAgent =
    rawAgent.planRequired && geminiLocked ? PROMPT_AGENTS[0] : rawAgent;

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, []);

  const triggerClass =
    variant === "landing"
      ? isDark
        ? "border-[#3E3E3A] bg-[#1A1917] text-[#ECEAE4] hover:border-[#D97757]"
        : "border-[#E4E1D8] bg-[#FAF9F5] text-[#1F1E1C] hover:border-[#C25A38]"
      : "border-[var(--claude-border)] bg-[var(--claude-bg)] text-[var(--claude-text)] hover:border-[var(--claude-accent)]";

  const popupClass =
    variant === "landing"
      ? isDark
        ? "border-[#3E3E3A] bg-[#1F1E1C]/98 text-[#ECEAE4]"
        : "border-[#E4E1D8] bg-[#FFFFFF]/98 text-[#1F1E1C]"
      : "border-[var(--claude-border)] bg-[var(--claude-surface)]/98 text-[var(--claude-text)]";

  const activeSurfaceClass =
    variant === "landing"
      ? isDark
        ? "border-[#D97757]/55 bg-[#2D2B28] shadow-xs"
        : "border-[#C25A38]/40 bg-[#FAF9F5] shadow-xs"
      : "border-[var(--claude-accent)]/45 bg-[var(--claude-bg)] shadow-xs";

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            role="listbox"
            aria-label="Pilih model AI"
            className={`absolute bottom-full left-0 mb-2 z-40 inline-flex max-w-[calc(100vw-2rem)] flex-nowrap items-center gap-1 overflow-x-auto rounded-full border p-1 shadow-xl backdrop-blur-xl ${popupClass}`}
          >
            {PROMPT_AGENTS.map((agent) => {
              const rowLocked = agent.planRequired && geminiLocked;
              const isActive = activeAgent.id === agent.id && !rowLocked;

              const optionTextClass = isActive
                ? variant === "landing"
                  ? isDark
                    ? "text-[#ECEAE4]"
                    : "text-[#1F1E1C]"
                  : "text-[var(--claude-text)]"
                : variant === "landing"
                  ? isDark
                    ? "text-[#9E9C95] hover:text-[#ECEAE4]"
                    : "text-[#6E6B63] hover:text-[#1F1E1C]"
                  : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]";

              return (
                <button
                  key={agent.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  aria-label={
                    rowLocked
                      ? `${agent.name} (Terkunci, klik untuk berlangganan)`
                      : agent.name
                  }
                  onClick={() => {
                    setIsOpen(false);
                    if (rowLocked) {
                      onRequireUpgrade?.();
                      return;
                    }
                    onSelectModel(agent.modelId);
                  }}
                  className={`relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#D97757] ${optionTextClass}`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={`${layoutNamespace}-active-bg`}
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-full border ${activeSurfaceClass}`}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {renderAgentIcon(agent.id, rowLocked, "size-4")}
                    <span>{agent.name}</span>
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Rounded Selected Model Box in Textarea */}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Model aktif: ${activeAgent.name}. Klik untuk memilih model`}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-[#D97757] disabled:cursor-not-allowed disabled:opacity-60 ${triggerClass}`}
      >
        {renderAgentIcon(activeAgent.id, activeAgent.planRequired && geminiLocked, "size-4")}
        <span>{activeAgent.name}</span>
        <ChevronUp
          size={13}
          strokeWidth={2.4}
          aria-hidden="true"
          className={`transition-transform duration-150 opacity-70 ${
            isOpen ? "rotate-180" : "rotate-0"
          }`}
        />
      </button>
    </div>
  );
};

const APP_TYPE_ORDER: PromptAppType[] = ["Web App", "Mobile App"];

export interface PromptAgentTextareaProps {
  value: string;
  onChange: (next: string) => void;
  appType?: PromptAppType;
  onChangeAppType?: (next: PromptAppType) => void;
  selectedModel?: string;
  onSelectModel?: (modelId: string) => void;
  geminiLocked?: boolean;
  onRequireUpgrade?: () => void;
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
  geminiLocked = true,
  onRequireUpgrade,
  onSubmit,
  isDark = false,
  placeholder = "Bangun web app, aplikasi mobile Flutter/Kotlin/Java, atau tulis tugas...",
  className = "",
}) => {
  const [internalModel, setInternalModel] = useState<string>(
    () => controlledModel || "qwen"
  );
  const [internalAppType, setInternalAppType] = useState<PromptAppType>("Web App");

  const activeModelId = controlledModel || internalModel;
  const selectedAgent = getAgentByModelId(activeModelId);
  const appType = controlledAppType ?? internalAppType;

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
    if (geminiLocked && isPlanModelId(modelId)) {
      onRequireUpgrade?.();
      return;
    }
    if (onSelectModel) {
      onSelectModel(modelId);
    } else {
      setInternalModel(modelId);
    }
  };

  const triggerSubmit = () => {
    onSubmit({
      message: value,
      agent: { ...selectedAgent, modelId: activeModelId },
      appType,
    });
  };

  return (
    <div
      className={`flex w-full flex-col items-center justify-center antialiased select-none ${className}`}
    >
      <div className="relative z-20 w-full">
        <LayoutGroup>
          <motion.div
            layout
            className={`rounded-[28px] border p-4 transition-all sm:rounded-[34px] sm:p-5 ${
              isDark
                ? "border-[#3E3E3A] bg-[#242320] text-[#ECEAE4] shadow-[0_32px_72px_rgba(0,0,0,0.45)]"
                : "border-[#E4E1D8] bg-[#FFFFFF] text-[#1F1E1C] shadow-[0_24px_60px_rgba(31,30,28,0.09)]"
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <HorizontalModelSwitcher
                selectedModel={activeModelId}
                onSelectModel={handleChooseModelId}
                geminiLocked={geminiLocked}
                onRequireUpgrade={onRequireUpgrade}
                variant="landing"
                isDark={isDark}
                layoutNamespace="landing-horizontal-model"
              />
            </div>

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
                className={`w-full resize-none border-none bg-transparent pt-0.5 text-[16px] font-normal leading-[1.55] outline-none sm:text-[18px] ${
                  isDark
                    ? "text-[#ECEAE4] placeholder:text-[#7E7B73]"
                    : "text-[#151515] placeholder:text-[#8E8A80]"
                }`}
              />
            </div>

            <div className="mt-4 flex w-full items-center justify-between gap-3 sm:mt-5">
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
