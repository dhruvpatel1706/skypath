import type { Airport, DatasetSummary, SearchField, SearchQuery, SearchResponse } from "./types";

const SEARCH_FIELDS: readonly string[] = ["origin", "destination", "date"];

interface ApiErrorDetails {
  code: string;
  status?: number;
  field?: SearchField;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number | null;
  readonly field: SearchField | null;

  constructor(message: string, details: ApiErrorDetails) {
    super(message);
    this.name = "ApiError";
    this.code = details.code;
    this.status = details.status ?? null;
    this.field = details.field ?? null;
  }
}

export function searchItineraries(
  query: SearchQuery,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const params = new URLSearchParams({
    origin: query.origin,
    destination: query.destination,
    date: query.date,
  });
  return getJson<SearchResponse>(`/api/search?${params}`, signal);
}

export async function fetchAirports(signal?: AbortSignal): Promise<Airport[]> {
  const body = await getJson<{ airports: Airport[] }>("/api/airports", signal);
  return body.airports;
}

export function fetchDataset(signal?: AbortSignal): Promise<DatasetSummary> {
  return getJson<DatasetSummary>("/api/dataset", signal);
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { signal, headers: { Accept: "application/json" } });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError(
      "We couldn't reach the flight search service. Check your connection and try again.",
      { code: "network_error" },
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw errorFrom(response.status, body);
  if (body === null || typeof body !== "object") {
    throw new ApiError("The flight search service sent a response we couldn't read.", {
      code: "bad_response",
      status: response.status,
    });
  }
  return body as T;
}

function errorFrom(status: number, body: unknown): ApiError {
  const detail = isRecord(body) && isRecord(body.error) ? body.error : null;
  if (detail && typeof detail.message === "string" && typeof detail.code === "string") {
    const field =
      typeof detail.field === "string" && SEARCH_FIELDS.includes(detail.field)
        ? (detail.field as SearchField)
        : undefined;
    return new ApiError(detail.message, { code: detail.code, status, field });
  }
  return new ApiError(
    `The flight search service returned an error (HTTP ${status}). Try again in a moment.`,
    { code: "http_error", status },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
