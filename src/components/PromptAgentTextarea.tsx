import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";

export type PromptAgentId = "qwen" | "gemini" | "meta";
export type PromptAppType = "Web App" | "Mobile App";

export interface PromptAgentOption {
  id: PromptAgentId;
  name: string;
  modelId: string;
  icon: React.ReactNode;
}

export const QwenIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <img
    src="/assets/aistudio/qwen_140b7d8b.jpg"
    alt=""
    aria-hidden="true"
    draggable={false}
    className={`rounded-full object-cover select-none ${className}`}
  />
);

export const GeminiIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <img
    src="/assets/aistudio/gemini_ee522449.jpg"
    alt=""
    aria-hidden="true"
    draggable={false}
    className={`rounded-full object-cover bg-white p-[1px] select-none ${className}`}
  />
);

export const MetaIcon: React.FC<{ className?: string }> = ({ className = "size-5" }) => (
  <img
    src="/assets/aistudio/meta_83a35dac.jpg"
    alt=""
    aria-hidden="true"
    draggable={false}
    className={`rounded-full object-cover bg-white p-[1px] select-none ${className}`}
  />
);

export const PROMPT_AGENTS: PromptAgentOption[] = [
  {
    id: "qwen",
    name: "Qwen",
    modelId: "qwen",
    icon: <QwenIcon className="size-5" />,
  },
  {
    id: "gemini",
    name: "Gemini",
    modelId: "gemini",
    icon: <GeminiIcon className="size-5" />,
  },
  {
    id: "meta",
    name: "Meta",
    modelId: "meta",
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
  return PROMPT_AGENTS[0];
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
  placeholder = "Bangun web app, aplikasi mobile Flutter, atau tulis tugas...",
  className = "",
}) => {
  const [internalAgent, setInternalAgent] = useState<PromptAgentOption>(
    () => (controlledModel ? getAgentByModelId(controlledModel) : PROMPT_AGENTS[0])
  );
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [internalAppType, setInternalAppType] = useState<PromptAppType>("Web App");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedAgent = controlledModel
    ? getAgentByModelId(controlledModel)
    : internalAgent;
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

  const handleChooseAgent = (agent: PromptAgentOption) => {
    if (onSelectModel) {
      onSelectModel(agent.modelId);
    } else {
      setInternalAgent(agent);
    }
    setIsMenuOpen(false);
  };

  const triggerSubmit = () => {
    onSubmit({
      message: value,
      agent: selectedAgent,
      appType,
    });
  };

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
                initial={{ opacity: 0, y: 10, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: 16, filter: "blur(8px)" }}
                transition={{
                  type: "spring",
                  stiffness: 400,
                  damping: 30,
                  mass: 0.8,
                }}
                role="listbox"
                aria-label="Pilih penyedia model AI"
                className={`absolute -top-16 left-0 z-30 flex w-fit origin-bottom-left items-center gap-1.5 rounded-full border p-1.5 backdrop-blur-xl shadow-lg ${
                  isDark
                    ? "border-[#3E3E3A] bg-[#1F1E1C]/95"
                    : "border-[#E4E1D8] bg-[#FAF9F5]/95"
                }`}
              >
                {PROMPT_AGENTS.map((agent) => {
                  const active = selectedAgent.id === agent.id;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      aria-label={agent.name}
                      title={agent.name}
                      onClick={() => handleChooseAgent(agent)}
                      className={`flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 transition-all active:scale-95 sm:h-11 ${
                        active
                          ? isDark
                            ? "border border-[#D97757]/60 bg-[#2D2B28] text-[#D97757] shadow-xs"
                            : "border border-[#C25A38]/40 bg-[#FFFFFF] text-[#C25A38] shadow-xs"
                          : isDark
                            ? "text-[#B6B4AC] hover:bg-white/[0.06] hover:text-[#ECEAE4]"
                            : "text-[#5E5B54] hover:bg-[#EFECE6] hover:text-[#1F1E1C]"
                      }`}
                    >
                      <span className="shrink-0">{agent.icon}</span>
                      <span className="text-[12.5px] font-medium whitespace-nowrap">
                        {agent.name}
                      </span>
                    </button>
                  );
                })}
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
                aria-label={`Model aktif: ${selectedAgent.name}. Klik untuk mengganti`}
                title={`Model aktif: ${selectedAgent.name}`}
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
