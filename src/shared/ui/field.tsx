"use client";

import { useId, type ChangeEvent, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

/** Classes for a text box. Pass true when its value is wrong. */
export const inputClass = (invalid = false) =>
  cn(
    "h-9 w-full rounded-[var(--r-control,10px)] border bg-white px-3 text-[14px] text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-foreground/35 disabled:opacity-60",
    invalid
      ? "border-(--st-danger)/70 shadow-[0_0_0_3px_color-mix(in_oklab,var(--st-danger)_12%,transparent)]"
      : "border-foreground/[0.12] hover:border-foreground/25 focus:border-foreground/40 focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--foreground)_10%,transparent)]",
  );

export const textareaClass = cn(inputClass(), "h-auto py-2 leading-5");

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  /** Gets the id to put on the control. */
  children: (id: string) => ReactNode;
}

/** Label above a control. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] leading-5 font-medium">
        {label}
      </label>
      {children(id)}
      {error ? <p className="pv-err">{error}</p> : null}
      {hint ? <p className="text-[12.5px] text-foreground/50">{hint}</p> : null}
    </div>
  );
}

interface TextFieldProps extends Omit<ComponentProps<"input">, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Rewrites the text while typing. Returns the new value. */
  format?: (event: ChangeEvent<HTMLInputElement>) => string;
  error?: string;
}

export function TextField({ label, value, onChange, format, error, ...props }: TextFieldProps) {
  return (
    <Field label={label} error={error}>
      {(id) => (
        <input
          id={id}
          className={inputClass()}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(format ? format(e) : e.target.value)}
          {...props}
        />
      )}
    </Field>
  );
}

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
}

export function TextAreaField({ label, value, onChange, rows = 3, placeholder }: TextAreaFieldProps) {
  return (
    <Field label={label}>
      {(id) => (
        <textarea
          id={id}
          rows={rows}
          placeholder={placeholder}
          className={textareaClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}
