import type { SearchQuery } from "../api/types";
import { normalizeCode } from "./airports";

export function readSearchParams(search: string): SearchQuery {
  const params = new URLSearchParams(search);
  return {
    origin: normalizeCode(params.get("origin") ?? ""),
    destination: normalizeCode(params.get("destination") ?? ""),
    date: (params.get("date") ?? "").trim(),
  };
}

export function toSearchString(query: SearchQuery): string {
  const params = new URLSearchParams({
    origin: query.origin,
    destination: query.destination,
    date: query.date,
  });
  return `?${params}`;
}
