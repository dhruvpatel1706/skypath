import { useEffect, useState } from "react";
import type { SearchField, SearchQuery } from "./api/types";
import { PlaneIcon } from "./components/icons";
import { Results } from "./components/Results";
import { ScheduleNotes } from "./components/ScheduleNotes";
import { SearchForm } from "./components/SearchForm";
import { useItinerarySearch } from "./hooks/useItinerarySearch";
import { useSchedule } from "./hooks/useSchedule";
import type { SortKey, StopsFilter } from "./lib/results";
import { readSearchParams, toSearchString } from "./lib/searchUrl";
import { validateSearch, type FieldErrors } from "./lib/validation";

interface FormValues {
  origin: string;
  destination: string;
  // null until the user picks one. Until then the form shows the schedule's first date.
  date: string | null;
}

const NO_AIRPORTS = [] as const;

function readLocation(): { form: FormValues; query: SearchQuery | null } {
  const params = readSearchParams(window.location.search);
  const checked = validateSearch(params, null);
  return {
    form: { origin: params.origin, destination: params.destination, date: params.date || null },
    query: checked.ok ? checked.query : null,
  };
}

export default function App() {
  const { schedule, reload } = useSchedule();
  const airports = schedule.status === "ready" ? schedule.airports : null;
  const dateRange = schedule.status === "ready" ? schedule.dataset.departureDates : null;

  const [initial] = useState(readLocation);
  const [form, setForm] = useState<FormValues>(initial.form);
  const [query, setQuery] = useState<SearchQuery | null>(initial.query);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sort, setSort] = useState<SortKey>("duration");
  const [stops, setStops] = useState<StopsFilter>("any");
  const search = useItinerarySearch(query);

  const values: SearchQuery = { ...form, date: form.date ?? dateRange?.first ?? "" };

  useEffect(() => {
    function followHistory() {
      const next = readLocation();
      setForm(next.form);
      setQuery(next.query);
      setErrors({});
      setStops("any");
    }
    window.addEventListener("popstate", followHistory);
    return () => window.removeEventListener("popstate", followHistory);
  }, []);

  useEffect(() => {
    document.title = query
      ? `${query.origin} to ${query.destination} | SkyPath flight search`
      : "SkyPath flight search";
  }, [query]);

  function runSearch(next: SearchQuery) {
    setForm(next);
    setQuery({ ...next });
    setErrors({});
    setStops("any");
    const url = toSearchString(next);
    if (url !== window.location.search) window.history.pushState(null, "", url);
  }

  function handleSubmit(): SearchField | null {
    const checked = validateSearch(values, airports);
    if (!checked.ok) {
      setErrors(checked.errors);
      return checked.firstInvalid;
    }
    runSearch(checked.query);
    return null;
  }

  function handleChange(field: SearchField, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSwap() {
    setForm((current) => ({
      ...current,
      origin: current.destination,
      destination: current.origin,
    }));
    setErrors((current) => ({ date: current.date }));
  }

  // A field the server rejected stays marked until its value changes.
  const shownErrors = { ...errors };
  if (search.status === "error" && search.error.field) {
    const field = search.error.field;
    if (!shownErrors[field] && values[field] === search.query[field]) {
      shownErrors[field] = search.error.message;
    }
  }

  return (
    <>
      <a
        href="#results"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-30 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        Skip to results
      </a>
      <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        <header className="py-5">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight"
          >
            <PlaneIcon className="text-accent" />
            SkyPath
          </a>
        </header>

        <main>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Find a flight</h1>
          <p className="mt-2 mb-6 text-muted">
            Nonstop and connecting flights with up to two stops, shortest trip first.
          </p>
          <SearchForm
            values={values}
            errors={shownErrors}
            airports={airports ?? NO_AIRPORTS}
            dateRange={dateRange}
            searching={search.status === "loading"}
            onChange={handleChange}
            onSwap={handleSwap}
            onSubmit={handleSubmit}
          />
          {schedule.status === "unavailable" && (
            <p className="mt-3 text-sm text-muted">
              The airport list didn't load, so suggestions are off. You can still search by airport
              code.{" "}
              <button type="button" onClick={reload} className="font-medium text-link">
                Retry
              </button>
            </p>
          )}
          <Results
            search={search}
            dateRange={dateRange}
            sort={sort}
            stops={stops}
            onSortChange={setSort}
            onStopsChange={setStops}
            onRetry={() => setQuery((current) => (current ? { ...current } : null))}
            onSearch={runSearch}
          />
        </main>

        {schedule.status === "ready" && (
          <footer className="mt-10 text-sm text-muted">
            <ScheduleNotes dataset={schedule.dataset} />
          </footer>
        )}
      </div>
    </>
  );
}
