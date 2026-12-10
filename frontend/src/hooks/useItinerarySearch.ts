import { useEffect, useState } from "react";
import { ApiError, searchItineraries } from "../api/client";
import type { SearchQuery, SearchResponse } from "../api/types";

export type SearchState =
  | { status: "idle" }
  | { status: "loading"; query: SearchQuery }
  | { status: "success"; query: SearchQuery; response: SearchResponse }
  | { status: "error"; query: SearchQuery; error: ApiError };

type Outcome =
  { query: SearchQuery; response: SearchResponse } | { query: SearchQuery; error: ApiError };

/**
 * Runs a search for each query object it is given. A query is identified by
 * object identity, so passing a fresh copy of the same values searches again.
 * An answer that arrives after the query has changed is dropped.
 */
export function useItinerarySearch(query: SearchQuery | null): SearchState {
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    searchItineraries(query, controller.signal).then(
      (response) => {
        if (!controller.signal.aborted) setOutcome({ query, response });
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) setOutcome({ query, error: toApiError(cause) });
      },
    );
    return () => controller.abort();
  }, [query]);

  if (!query) return { status: "idle" };
  if (outcome?.query !== query) return { status: "loading", query };
  if ("error" in outcome) return { status: "error", query, error: outcome.error };
  return { status: "success", query, response: outcome.response };
}

function toApiError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  return new ApiError("Something went wrong while searching. Please try again.", {
    code: "unexpected",
  });
}
