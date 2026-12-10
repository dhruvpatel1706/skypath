import { AlertIcon } from "./icons";

interface Props {
  id: string;
  error?: string;
  hint?: string;
}

/** The line under a field: the error when there is one, otherwise a hint. */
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
