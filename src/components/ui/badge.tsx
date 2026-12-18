import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 tabular-nums",
  {
    variants: {
      variant: {
        default:
          "border-[var(--claude-border)] bg-[var(--claude-bubble)] text-[var(--claude-text)]",
        accent:
          "border-[var(--claude-accent)]/35 bg-[var(--claude-accent)]/10 text-[var(--claude-accent)]",
        success:
          "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        warning:
          "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        destructive:
          "border-red-600/30 bg-red-500/10 text-red-700 dark:text-red-400",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export const Badge: React.FC<BadgeProps> = ({ className, variant, ...props }) => (
  <span className={cn(badgeVariants({ variant }), className)} {...props} />
);
