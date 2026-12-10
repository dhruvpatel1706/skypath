import { useId, useRef, type FormEvent } from "react";
import type { Airport, DateRange, SearchField, SearchQuery } from "../api/types";
import { formatDateRange } from "../lib/datetime";
import type { FieldErrors } from "../lib/validation";
import { AirportInput } from "./AirportInput";
import { FieldMessage, inputClass } from "./field";
import { SwapIcon } from "./icons";

interface Props {
  values: SearchQuery;
  errors: FieldErrors;
  airports: readonly Airport[];
  dateRange: DateRange | null;
  searching: boolean;
  onChange: (field: SearchField, value: string) => void;
  onSwap: () => void;
  // Returns the first invalid field so the form can move focus to it.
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
      className="relative grid gap-x-3 gap-y-4 rounded-2xl bg-surface p-4 shadow-sm sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_14rem_auto]"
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
        className="absolute top-2.5 right-4 flex size-8 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-fill hover:text-ink active:bg-fill-strong sm:static sm:mt-7.5 sm:size-10 sm:border sm:border-line sm:text-lg"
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
          className={inputClass(Boolean(errors.date))}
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
        className="h-11 rounded-full bg-accent px-7 font-medium text-white transition-colors duration-150 hover:bg-accent-hover active:bg-accent-pressed sm:col-start-3 sm:mt-7 lg:col-start-auto"
      >
        {searching ? "Searching…" : "Search"}
      </button>
    </form>
  );
}
