"use client";

import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive";
export type ButtonSize = "md" | "lg" | "sm";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[#C65D25] text-white hover:bg-[#A94B1C] active:bg-[#934016] border border-transparent disabled:bg-[#E8E3DD] disabled:text-[#716A63]",
  secondary:
    "bg-white text-[#202020] border border-[#E8E3DD] hover:bg-[#F1ECE5] active:bg-[#E8E3DD] disabled:bg-[#FAF8F5] disabled:text-[#716A63]",
  tertiary:
    "bg-transparent text-[#202020] border border-transparent hover:bg-[#F1ECE5] active:bg-[#E8E3DD] disabled:text-[#716A63]",
  destructive:
    "bg-[#B91C1C] text-white hover:bg-[#991B1B] active:bg-[#7F1D1D] border border-transparent disabled:bg-[#FEE2E2] disabled:text-[#B91C1C]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3 text-sm rounded-[8px]",
  md: "min-h-[44px] px-4 text-[15px] rounded-[10px]",
  lg: "min-h-[48px] px-5 text-[15px] rounded-[10px]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", loading = false, disabled, children, className = "", type = "button", ...props }, ref) => {
    const isDisabled = disabled || loading;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`inline-flex items-center justify-center gap-2 font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";
