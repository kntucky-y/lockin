import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "quiet" | "danger" | "plain";

const variants: Record<Variant, string> = {
  primary: "bg-text font-medium text-surface hover:-translate-y-px",
  quiet: "border border-border bg-surface hover:-translate-y-px hover:shadow-lift",
  danger: "text-danger hover:bg-text/7",
  plain: "hover:bg-text/7",
};

/** Also for a link that looks like one. */
export const buttonLook = (variant: Variant, className?: string) =>
  cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-3 py-1.5 min-[900px]:min-h-9",
    "transition duration-200 ease-soft active:translate-y-0 active:scale-[0.98]",
    "disabled:pointer-events-none disabled:opacity-60 aria-busy:cursor-progress",
    // The spinner takes the icon's place.
    "aria-busy:[&>svg]:hidden",
    variants[variant],
    className,
  );

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; busy?: boolean };

export function Button({ variant = "primary", busy = false, className, disabled, children, type = "button", ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      className={buttonLook(variant, className)}
    >
      {busy && (
        <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
