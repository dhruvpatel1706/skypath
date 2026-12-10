import { AlertIcon } from "./icons";

export function inputClass(invalid: boolean): string {
  const state = invalid
    ? "border-danger focus:ring-danger/20"
    : "border-line hover:border-muted/60 focus:border-accent focus:ring-accent/20";
  return `h-11 w-full rounded-xl border bg-surface px-3 text-base outline-hidden transition-[border-color,box-shadow] duration-150 placeholder:text-muted focus:ring-4 ${state}`;
}

// Shared by the airport suggestions and the sort menu.
export const menuClass =
  "absolute z-20 rounded-xl bg-surface p-1 shadow-xl ring-1 ring-black/10 motion-safe:animate-pop dark:ring-white/15";

interface Props {
  id: string;
  error?: string;
  hint?: string;
}

export function FieldMessage({ id, error, hint }: Props) {
  if (error) {
    return (
      <p id={id} role="alert" className="flex items-start gap-1.5 text-sm text-danger">
        <AlertIcon className="mt-0.5 shrink-0" />
        <span>{error}</span>
      </p>
    );
  }
  return (
    <p id={id} className="min-h-5 truncate text-sm text-muted">
      {hint}
    </p>
  );
}
