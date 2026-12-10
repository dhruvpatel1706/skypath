import type { Airport, SearchField, SearchQuery } from "../api/types";
import { findAirport, looksLikeCode, normalizeCode } from "./airports";
import { isRealDate } from "./datetime";

export type FieldErrors = Partial<Record<SearchField, string>>;

export type Validation =
  { ok: true; query: SearchQuery } | { ok: false; errors: FieldErrors; firstInvalid: SearchField };

const FIELD_ORDER: readonly SearchField[] = ["origin", "destination", "date"];

/**
 * Checks the form before anything is sent. `airports` is null while the list is
 * still loading or failed to load; in that case the server decides whether a
 * well-formed code exists.
 */
export function validateSearch(
  values: SearchQuery,
  airports: readonly Airport[] | null,
): Validation {
  const origin = normalizeCode(values.origin);
  const destination = normalizeCode(values.destination);
  const date = values.date.trim();

  const errors: FieldErrors = {};
  const originError = airportError(origin, airports, "Enter where you're flying from.");
  const destinationError = airportError(destination, airports, "Enter where you're flying to.");
  if (originError) errors.origin = originError;
  if (destinationError) {
    errors.destination = destinationError;
  } else if (!originError && origin === destination) {
    errors.destination = "Origin and destination need to be different airports.";
  }
  if (!date) {
    errors.date = "Choose a departure date.";
  } else if (!isRealDate(date)) {
    errors.date = "Enter a real date as YYYY-MM-DD, for example 2024-03-15.";
  }

  const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
  if (firstInvalid) return { ok: false, errors, firstInvalid };
  return { ok: true, query: { origin, destination, date } };
}

function airportError(
  code: string,
  airports: readonly Airport[] | null,
  whenEmpty: string,
): string | null {
  if (!code) return whenEmpty;
  if (!looksLikeCode(code)) return "Use a 3-letter airport code, like JFK.";
  if (airports && !findAirport(airports, code)) {
    return `${code} isn't in the schedule. Pick an airport from the list.`;
  }
  return null;
}
