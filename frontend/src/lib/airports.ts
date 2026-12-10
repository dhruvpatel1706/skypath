import type { Airport } from "../api/types";

const CODE = /^[A-Z]{3}$/;

export function normalizeCode(text: string): string {
  return text.trim().toUpperCase();
}

export function looksLikeCode(text: string): boolean {
  return CODE.test(normalizeCode(text));
}

export function findAirport(airports: readonly Airport[], text: string): Airport | undefined {
  const code = normalizeCode(text);
  return airports.find((airport) => airport.code === code);
}

/** Airports matching what was typed: by code first, then city, then any word of the name. */
export function matchAirports(airports: readonly Airport[], text: string): Airport[] {
  const needle = text.trim().toLowerCase();
  if (!needle) return [...airports];

  return airports
    .map((airport) => ({ airport, rank: rank(airport, needle) }))
    .filter((entry) => entry.rank < NO_MATCH)
    .sort((a, b) => a.rank - b.rank || a.airport.code.localeCompare(b.airport.code))
    .map((entry) => entry.airport);
}

const NO_MATCH = 5;

function rank(airport: Airport, needle: string): number {
  const code = airport.code.toLowerCase();
  const city = airport.city.toLowerCase();
  const name = airport.name.toLowerCase();
  if (code === needle) return 0;
  if (code.startsWith(needle)) return 1;
  if (city.startsWith(needle)) return 2;
  if (name.startsWith(needle)) return 3;
  const words = `${city} ${name}`.split(/[^a-z0-9]+/);
  if (words.some((word) => word.startsWith(needle))) return 4;
  return NO_MATCH;
}
