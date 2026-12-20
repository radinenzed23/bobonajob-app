"use client";
import { useTransition } from "react";

// A dropdown that saves as soon as it changes.
export function StatusSelect({
  value, options, onChange, className = "",
}: { value: string; options: readonly { key: string; label: string }[]; onChange: (v: string) => Promise<void>; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      className={`input py-1 text-xs ${pending ? "opacity-60" : ""} ${className}`}
      defaultValue={value}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        start(() => onChange(v));
      }}
    >
      {options.map((o) => (
        <option key={o.key} value={o.key}>{o.label}</option>
      ))}
    </select>
  );
}
