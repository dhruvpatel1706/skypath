import { useId, useRef, type FormEvent } from "react";
import type { Airport, DateRange, SearchField, SearchQuery } from "../api/types";
import { formatDateRange } from "../lib/datetime";
import type { FieldErrors } from "../lib/validation";
import { AirportInput } from "./AirportInput";
import { FieldMessage } from "./FieldMessage";
import { SearchIcon, SwapIcon } from "./icons";

interface Props {
  values: SearchQuery;
  errors: FieldErrors;
  airports: readonly Airport[];
  dateRange: DateRange | null;
  searching: boolean;
  onChange: (field: SearchField, value: string) => void;
  onSwap: () => void;
  /** Validates and starts the search. Returns the first invalid field, if any. */
  onSubmit: () => SearchField | null;
}

export function SearchForm({
  values,
  errors,
  airports,
  dateRange,
  searching,
  onChange,
  onSwap,
  onSubmit,
}: Props) {
  const dateId = useId();
  const dateMessageId = `${dateId}-message`;
  const originRef = useRef<HTMLInputElement>(null);
  const destinationRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const invalid = onSubmit();
    if (invalid === "origin") originRef.current?.focus();
    if (invalid === "destination") destinationRef.current?.focus();
    if (invalid === "date") dateRef.current?.focus();
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label="Flight search"
      className="relative grid gap-x-3 gap-y-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_14rem_auto]"
    >
      <AirportInput
        label="From"
        value={values.origin}
        onChange={(value) => onChange("origin", value)}
        airports={airports}
        error={errors.origin}
        inputRef={originRef}
      />
      <button
        type="button"
        onClick={onSwap}
        aria-label="Swap origin and destination"
        title="Swap origin and destination"
        className="absolute top-2.5 right-4 flex size-8 items-center justify-center rounded-full border border-line-strong bg-surface text-muted hover:bg-sunken hover:text-ink sm:static sm:mt-8 sm:size-10 sm:text-lg"
      >
        <SwapIcon className="rotate-90 sm:rotate-0" />
      </button>
      <AirportInput
        label="To"
        value={values.destination}
        onChange={(value) => onChange("destination", value)}
        airports={airports}
        error={errors.destination}
        inputRef={destinationRef}
      />
      <div className="flex flex-col gap-2 sm:col-start-1 lg:col-start-auto">
        <label htmlFor={dateId} className="text-sm font-medium">
          Departure date
        </label>
        <input
          ref={dateRef}
          id={dateId}
          type="date"
          required
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={dateMessageId}
          value={values.date}
          onChange={(event) => onChange("date", event.target.value)}
          className={`h-12 w-full rounded-lg border bg-surface px-3 text-base font-medium ${
            errors.date ? "border-danger" : "border-line-strong"
          }`}
        />
        <FieldMessage
          id={dateMessageId}
          error={errors.date}
          hint={
            dateRange ? `Schedule: ${formatDateRange(dateRange.first, dateRange.last)}` : undefined
          }
        />
      </div>
      <button
        type="submit"
        aria-busy={searching}
        className="flex h-12 items-center justify-center gap-2 rounded-lg bg-signal px-6 font-semibold text-on-signal hover:bg-signal-hover sm:col-start-3 sm:mt-7 lg:col-start-auto"
      >
        <SearchIcon className="text-lg" />
        {searching ? "Searching" : "Search flights"}
      </button>
    </form>
  );
}
