"use client";

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
  optionalLabel?: string;
  labelTrailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      helperText,
      error,
      optionalLabel,
      labelTrailing,
      id,
      className = "",
      required,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-sm font-medium text-[#202020]">
            {label}
            {required && <span className="ml-1 text-[#B91C1C]" aria-hidden="true">*</span>}
            {optionalLabel && (
              <span className="ml-1.5 text-xs font-normal text-[#716A63]">({optionalLabel})</span>
            )}
          </label>
          {labelTrailing}
        </div>
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={`min-h-[44px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-[15px] text-[#202020] placeholder:text-[#716A63]/70 transition-colors disabled:bg-[#F1ECE5] disabled:text-[#716A63] ${
            error ? "border-[#B91C1C]" : "border-[#E8E3DD] focus:border-[#C65D25]"
          } ${className}`}
          {...props}
        />
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-[#B91C1C]">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="text-xs text-[#716A63]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = "Input";
