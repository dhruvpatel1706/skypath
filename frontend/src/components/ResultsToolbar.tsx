import { useId } from "react";
import { STOP_COUNTS, type SortKey, type StopsFilter } from "../lib/results";
import { formatStops } from "../lib/format";

interface Props {
  total: number;
  counts: Record<0 | 1 | 2, number>;
  stops: StopsFilter;
  sort: SortKey;
  onStopsChange: (stops: StopsFilter) => void;
  onSortChange: (sort: SortKey) => void;
}

const SORT_LABELS: Record<SortKey, string> = {
  duration: "Shortest trip",
  price: "Lowest price",
  departure: "Earliest departure",
};

export function ResultsToolbar({ total, counts, stops, sort, onStopsChange, onSortChange }: Props) {
  const groupName = useId();
  const sortId = useId();
  const choices: { value: StopsFilter; label: string; count: number }[] = [
    { value: "any", label: "All", count: total },
    ...STOP_COUNTS.map((value) => ({ value, label: formatStops(value), count: counts[value] })),
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <fieldset>
        <legend className="sr-only">Filter by stops</legend>
        <div className="flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1">
          {choices.map((choice) => (
            <label key={choice.value} className="relative">
              <input
                type="radio"
                name={groupName}
                className="peer sr-only"
                checked={stops === choice.value}
                disabled={choice.count === 0}
                onChange={() => onStopsChange(choice.value)}
              />
              <span className="block cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium peer-checked:bg-ink peer-checked:text-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus peer-disabled:cursor-not-allowed peer-disabled:opacity-45">
                {choice.label} <span className="font-mono text-xs opacity-75">{choice.count}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center gap-2 text-sm">
        <label htmlFor={sortId} className="text-muted">
          Sort by
        </label>
        <select
          id={sortId}
          value={sort}
          onChange={(event) => onSortChange(event.target.value as SortKey)}
          className="h-10 rounded-lg border border-line-strong bg-surface px-2 font-medium"
        >
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
