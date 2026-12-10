import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from "react";
import type { Airport } from "../api/types";
import { findAirport, looksLikeCode, matchAirports, normalizeCode } from "../lib/airports";
import { FieldMessage } from "./FieldMessage";

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  airports: readonly Airport[];
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
}

/**
 * A text field with airport suggestions, following the ARIA combobox pattern.
 * Free text stays allowed, so a code that is not in the list can still be
 * typed and searched.
 */
export function AirportInput({ label, value, onChange, airports, error, inputRef }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const messageId = `${id}-message`;
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const options = open ? matchAirports(airports, value) : [];
  const expanded = options.length > 0;
  const active = options[activeIndex];
  const resolved = findAirport(airports, value);

  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function choose(airport: Airport) {
    onChange(airport.code);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const count = (open ? options : matchAirports(airports, value)).length;
      if (count === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      setActiveIndex((current) => {
        if (!open || current === -1) return step === 1 ? 0 : count - 1;
        return (current + step + count) % count;
      });
    } else if (event.key === "Enter") {
      if (active) {
        event.preventDefault();
        choose(active);
      } else {
        close();
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  }

  function handleBlur() {
    close();
    if (looksLikeCode(value) && value !== normalizeCode(value)) onChange(normalizeCode(value));
  }

  return (
    <div className="relative flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active ? optionId(id, active) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={messageId}
        required
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="City or airport code"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onClick={() => setOpen(true)}
        onFocus={(event) => event.target.select()}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`h-12 w-full rounded-lg border bg-surface px-3 text-base font-medium placeholder:font-normal placeholder:text-muted ${
          error ? "border-danger" : "border-line-strong"
        }`}
      />
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={`${label} airports`}
        hidden={!expanded}
        onMouseDown={(event) => event.preventDefault()}
        className="absolute top-20 z-20 max-h-72 w-full min-w-72 overflow-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
      >
        {options.map((airport, index) => (
          <li
            key={airport.code}
            id={optionId(id, airport)}
            role="option"
            aria-selected={index === activeIndex}
            onClick={() => choose(airport)}
            onMouseMove={() => setActiveIndex(index)}
            className={`flex cursor-pointer items-baseline gap-3 px-3 py-2 ${
              index === activeIndex ? "bg-sunken" : ""
            }`}
          >
            <span className="w-10 shrink-0 font-mono font-semibold">{airport.code}</span>
            <span className="shrink-0">{airport.city}</span>
            <span className="truncate text-sm text-muted">
              {airport.name}, {airport.country}
            </span>
          </li>
        ))}
      </ul>
      <FieldMessage
        id={messageId}
        error={error}
        hint={resolved ? `${resolved.city} · ${resolved.name}` : undefined}
      />
    </div>
  );
}

function optionId(inputId: string, airport: Airport): string {
  return `${inputId}-${airport.code}`;
}
