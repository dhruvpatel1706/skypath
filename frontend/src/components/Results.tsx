import type { ReactNode } from "react";
import type { Airport, DateRange, SearchQuery } from "../api/types";
import type { SearchState } from "../hooks/useItinerarySearch";
import { formatDateRange, formatDay, formatLongDate } from "../lib/datetime";
import { plural } from "../lib/format";
import { arrange, countByStops, type SortKey, type StopsFilter } from "../lib/results";
import { AlertIcon } from "./icons";
import { ItineraryCard } from "./ItineraryCard";
import { ResultsToolbar } from "./ResultsToolbar";

interface Props {
  search: SearchState;
  dateRange: DateRange | null;
  sort: SortKey;
  stops: StopsFilter;
  onSortChange: (sort: SortKey) => void;
  onStopsChange: (stops: StopsFilter) => void;
  onRetry: () => void;
  onSearch: (query: SearchQuery) => void;
}

const EXAMPLES = [
  { origin: "JFK", destination: "LAX", note: "Direct and connecting" },
  { origin: "SFO", destination: "NRT", note: "International connection" },
  { origin: "BOS", destination: "SEA", note: "Connections only" },
  { origin: "SYD", destination: "LAX", note: "Across the date line" },
];

export function Results({
  search,
  dateRange,
  sort,
  stops,
  onSortChange,
  onStopsChange,
  onRetry,
  onSearch,
}: Props) {
  return (
    <section
      id="results"
      tabIndex={-1}
      aria-label="Search results"
      aria-busy={search.status === "loading"}
      className="mt-8 scroll-mt-4 outline-none"
    >
      <p role="status" className="sr-only">
        {announcement(search)}
      </p>
      {search.status === "idle" && <Welcome dateRange={dateRange} onSearch={onSearch} />}
      {search.status === "loading" && <LoadingList />}
      {search.status === "error" &&
        (search.error.field ? (
          <Panel title="Check the highlighted field">
            <p>Fix it above and search again.</p>
          </Panel>
        ) : (
          <Panel title="We couldn't complete that search" tone="danger">
            <p className="max-w-prose">{search.error.message}</p>
            <PanelButton onClick={onRetry}>Try again</PanelButton>
          </Panel>
        ))}
      {search.status === "success" && search.response.itineraries.length === 0 && (
        <NoItineraries
          origin={search.response.origin}
          destination={search.response.destination}
          query={search.query}
          dateRange={dateRange}
          onSearch={onSearch}
        />
      )}
      {search.status === "success" && search.response.itineraries.length > 0 && (
        <>
          <div className="mb-4">
            <h2 className="text-xl font-semibold">
              {plural(search.response.itineraries.length, "itinerary", "itineraries")} from{" "}
              {place(search.response.origin)} to {place(search.response.destination)}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Departing {formatLongDate(search.response.date)}. Times are local to each airport.
            </p>
          </div>
          <ResultsToolbar
            total={search.response.itineraries.length}
            counts={countByStops(search.response.itineraries)}
            stops={stops}
            sort={sort}
            onStopsChange={onStopsChange}
            onSortChange={onSortChange}
          />
          <ol className="mt-4 flex flex-col gap-3">
            {arrange(search.response.itineraries, sort, stops).map((itinerary) => (
              <ItineraryCard key={itinerary.id} itinerary={itinerary} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function announcement(search: SearchState): string {
  if (search.status === "loading") return "Searching for itineraries.";
  if (search.status === "success") {
    const count = search.response.itineraries.length;
    return count === 0
      ? "No itineraries found."
      : `${plural(count, "itinerary", "itineraries")} found.`;
  }
  return "";
}

function place(airport: Airport): string {
  return `${airport.city} (${airport.code})`;
}

function Welcome({
  dateRange,
  onSearch,
}: {
  dateRange: DateRange | null;
  onSearch: (query: SearchQuery) => void;
}) {
  return (
    <Panel title="Search the schedule">
      <p className="max-w-prose">
        Pick two airports and a date to see nonstop flights and connections with up to two stops,
        shortest trip first.
      </p>
      {dateRange && (
        <>
          <p className="mt-5 text-sm font-medium text-ink">Or start with one of these routes</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {EXAMPLES.map((example) => (
              <li key={`${example.origin}-${example.destination}`}>
                <button
                  type="button"
                  onClick={() =>
                    onSearch({
                      origin: example.origin,
                      destination: example.destination,
                      date: dateRange.first,
                    })
                  }
                  className="flex w-full flex-col items-start rounded-lg border border-line bg-surface px-3 py-2 text-left hover:border-line-strong hover:bg-sunken"
                >
                  <span className="font-mono font-semibold text-ink">
                    {example.origin} to {example.destination}
                  </span>
                  <span className="text-sm">{example.note}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

function NoItineraries({
  origin,
  destination,
  query,
  dateRange,
  onSearch,
}: {
  origin: Airport;
  destination: Airport;
  query: SearchQuery;
  dateRange: DateRange | null;
  onSearch: (query: SearchQuery) => void;
}) {
  const outsideSchedule =
    dateRange !== null && (query.date < dateRange.first || query.date > dateRange.last);
  return (
    <Panel title="No itineraries found">
      <p className="max-w-prose">
        Nothing in the schedule gets from {place(origin)} to {place(destination)} on{" "}
        {formatLongDate(query.date)} with two stops or fewer.
      </p>
      {outsideSchedule && (
        <>
          <p className="mt-2">
            The schedule only has departures {dateRange.first === dateRange.last ? "on" : "from"}{" "}
            {formatDateRange(dateRange.first, dateRange.last)}.
          </p>
          <PanelButton onClick={() => onSearch({ ...query, date: dateRange.first })}>
            Search {formatDay(dateRange.first)} instead
          </PanelButton>
        </>
      )}
    </Panel>
  );
}

function LoadingList() {
  return (
    <ol aria-hidden="true" className="flex flex-col gap-3 motion-safe:animate-pulse">
      {[0, 1, 2].map((row) => (
        <li key={row} className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between gap-8">
            <div className="h-12 grow rounded-md bg-sunken" />
            <div className="h-8 w-20 rounded-md bg-sunken" />
          </div>
          <div className="mt-5 h-4 w-2/3 rounded bg-sunken" />
          <div className="mt-2 h-4 w-1/2 rounded bg-sunken" />
        </li>
      ))}
    </ol>
  );
}

function Panel({
  title,
  tone = "neutral",
  children,
}: {
  title: string;
  tone?: "neutral" | "danger";
  children: ReactNode;
}) {
  const danger = tone === "danger";
  return (
    <div
      role={danger ? "alert" : undefined}
      className={`rounded-xl border p-5 text-muted sm:p-6 ${
        danger ? "border-danger bg-danger-soft" : "border-line bg-surface"
      }`}
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
        {danger && <AlertIcon className="shrink-0 text-danger" />}
        {title}
      </h2>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function PanelButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-4 h-10 rounded-lg border border-ink bg-surface px-4 font-medium text-ink hover:bg-sunken"
    >
      {children}
    </button>
  );
}
