import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from "react";
import type { Airport } from "../api/types";
import {
  airportLabel,
  findAirport,
  looksLikeCode,
  matchAirports,
  normalizeCode,
} from "../lib/airports";
import { FieldMessage, inputClass, menuClass } from "./field";

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  airports: readonly Airport[];
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
}

// ARIA combobox. Free text is allowed on purpose, so a code that isn't in the
// list can still be typed and sent to the API.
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
        className={inputClass(Boolean(error))}
      />
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={`${label} airports`}
        hidden={!expanded}
        onMouseDown={(event) => event.preventDefault()}
        className={`${menuClass} top-19 max-h-80 w-full min-w-72 overflow-auto`}
      >
        {options.map((airport, index) => (
          <li
            key={airport.code}
            id={optionId(id, airport)}
            role="option"
            aria-selected={index === activeIndex}
            onClick={() => choose(airport)}
            onMouseMove={() => setActiveIndex(index)}
            className={`flex cursor-default items-center gap-3 rounded-lg px-2 py-1.5 ${
              index === activeIndex ? "bg-fill" : ""
            }`}
          >
            <span className="flex h-8 w-12 shrink-0 items-center justify-center rounded-md bg-fill-strong text-xs font-semibold tracking-wide">
              {airport.code}
            </span>
            <span className="min-w-0 grow">
              <span className="block truncate font-medium">{airport.city}</span>
              <span className="block truncate text-sm text-muted">{airport.name}</span>
            </span>
            <span className="text-xs text-muted">{airport.country}</span>
          </li>
        ))}
      </ul>
      <FieldMessage
        id={messageId}
        error={error}
        hint={resolved ? airportLabel(resolved) : undefined}
      />
    </div>
  );
}

function optionId(inputId: string, airport: Airport): string {
  return `${inputId}-${airport.code}`;
}
