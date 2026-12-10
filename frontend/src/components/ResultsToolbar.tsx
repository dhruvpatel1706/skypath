import { useId } from "react";
import { formatStops } from "../lib/format";
import { STOP_COUNTS, type SortKey, type StopsFilter } from "../lib/results";
import { Select } from "./Select";

interface Props {
  total: number;
  counts: Record<0 | 1 | 2, number>;
  stops: StopsFilter;
  sort: SortKey;
  onStopsChange: (stops: StopsFilter) => void;
  onSortChange: (sort: SortKey) => void;
}

const SORT_OPTIONS: readonly { value: SortKey; label: string }[] = [
  { value: "duration", label: "Shortest trip" },
  { value: "price", label: "Lowest price" },
  { value: "departure", label: "Earliest departure" },
];

export function ResultsToolbar({ total, counts, stops, sort, onStopsChange, onSortChange }: Props) {
  const groupName = useId();
  const choices: { value: StopsFilter; label: string; count: number }[] = [
    { value: "any", label: "All", count: total },
    ...STOP_COUNTS.map((value) => ({ value, label: formatStops(value), count: counts[value] })),
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <fieldset>
        <legend className="sr-only">Filter by stops</legend>
        <div className="flex rounded-[10px] bg-fill-strong p-0.5 dark:bg-surface">
          {choices.map((choice) => (
            <label key={choice.value}>
              <input
                type="radio"
                name={groupName}
                className="peer sr-only"
                checked={stops === choice.value}
                disabled={choice.count === 0}
                onChange={() => onStopsChange(choice.value)}
              />
              <span className="block cursor-default rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 peer-checked:bg-surface peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:opacity-40 dark:peer-checked:bg-fill-strong">
                {choice.label}{" "}
                <span className="font-normal text-muted tabular-nums">{choice.count}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Select label="Sort by" value={sort} options={SORT_OPTIONS} onChange={onSortChange} />
    </div>
  );
}
