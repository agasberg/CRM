import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { RequiredMark } from "./RequiredMark";

const control =
  "w-full min-h-11 rounded-control border bg-white px-3 py-2 text-base text-ink " +
  "placeholder:text-ink-muted/80 focus-visible:outline-offset-0";

function borderFor(error?: string) {
  return error ? "border-overdue" : "border-line hover:border-ink-muted";
}

type FieldProps = {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
};

/** Label + control + hint + error message, correctly linked for screen readers. */
export function Field({ id, label, required, hint, error, children, className }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="text-overdue" aria-hidden="true">
            {" "}*
          </span>
        )}
        {required && <RequiredMark />}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-overdue" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, hint?: string, error?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

type ControlExtras = { error?: string; hint?: string };

export function Input({ id, error, hint, className, ...rest }: ComponentProps<"input"> & ControlExtras & { id: string }) {
  return (
    <input
      id={id}
      name={rest.name ?? id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      className={cn(control, borderFor(error), className)}
      {...rest}
    />
  );
}

export function Textarea({ id, error, hint, className, rows = 4, ...rest }: ComponentProps<"textarea"> & ControlExtras & { id: string }) {
  return (
    <textarea
      id={id}
      name={rest.name ?? id}
      rows={rows}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      className={cn(control, borderFor(error), "leading-relaxed", className)}
      {...rest}
    />
  );
}

type Option = { value: string; label: string };
/** Options shown under a heading in the list (an <optgroup>). */
export type OptionGroup = { label: string; options: Option[] };

export function Select({
  id,
  error,
  hint,
  options,
  groups,
  placeholder,
  className,
  ...rest
}: ComponentProps<"select"> & ControlExtras & { id: string; options: Option[]; groups?: OptionGroup[]; placeholder?: string }) {
  return (
    <select
      id={id}
      name={rest.name ?? id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      className={cn(control, borderFor(error), "pr-8", className)}
      {...rest}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {groups?.filter((g) => g.options.length > 0).map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

export function Checkbox({ id, label, className, ...rest }: ComponentProps<"input"> & { id: string; label: string }) {
  return (
    <label htmlFor={id} className={cn("inline-flex min-h-11 cursor-pointer items-center gap-3 text-base", className)}>
      <input id={id} name={rest.name ?? id} type="checkbox" className="h-5 w-5 accent-navy" {...rest} />
      {label}
    </label>
  );
}
