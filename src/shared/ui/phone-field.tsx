"use client";

import { type ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { mobileDigits, typedMobile } from "@/shared/lib/phone";
import { Field, inputClass } from "./field";

type PhoneInputProps = Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & { value: string; onChange: (value: string) => void };

/** The box for an Indian mobile number, with +91 already in it. It looks like the other boxes around it. */
export function PhoneInput({ value, onChange, className, ...props }: PhoneInputProps) {
  return (
    <div className="ph relative flex w-full min-w-0">
      {/* not a span: some forms style every span in them as a label */}
      <i aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[14px] not-italic opacity-55">
        +91
      </i>
      <input
        inputMode="numeric"
        placeholder="98765 43210"
        {...props}
        type="tel"
        className={cn(className, "w-full min-w-0 pl-12!")}
        value={mobileDigits(value)}
        onChange={(event) => onChange(typedMobile(event.target.value))}
      />
    </div>
  );
}

interface PhoneFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
}

export function PhoneField({ label, value, onChange, required, error }: PhoneFieldProps) {
  return (
    <Field label={label} required={required} error={error}>
      {(id) => (
        <PhoneInput id={id} className={inputClass(!!error)} aria-invalid={error ? true : undefined} aria-required={required} value={value} onChange={onChange} />
      )}
    </Field>
  );
}
