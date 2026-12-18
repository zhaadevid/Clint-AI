import * as React from "react";
import { cn } from "../../lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        "flex h-7 w-full rounded-md border border-[var(--claude-border)] bg-[var(--claude-surface)] px-2.5 py-1 text-xs text-[var(--claude-text)] placeholder:text-[var(--claude-text-muted)]/70 transition-colors focus-visible:outline-none focus-visible:border-[var(--claude-accent)] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";
