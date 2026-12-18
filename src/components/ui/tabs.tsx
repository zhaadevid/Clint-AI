import * as React from "react";
import { cn } from "../../lib/utils";

interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {}

export const TabsList: React.FC<TabsListProps> = ({ className, ...props }) => (
  <div
    role="tablist"
    className={cn(
      "inline-flex items-center rounded-lg border border-[var(--claude-border)] bg-[var(--claude-bubble)] p-0.5 gap-0.5",
      className
    )}
    {...props}
  />
);

interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export const TabsTrigger: React.FC<TabsTriggerProps> = ({
  active = false,
  className,
  type = "button",
  ...props
}) => (
  <button
    type={type}
    role="tab"
    aria-selected={active}
    className={cn(
      "inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--claude-accent)]",
      active
        ? "bg-[var(--claude-surface)] text-[var(--claude-text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
        : "text-[var(--claude-text-muted)] hover:text-[var(--claude-text)]",
      className
    )}
    {...props}
  />
);
