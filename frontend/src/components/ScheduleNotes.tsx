import type { DataIssue, DatasetSummary } from "../api/types";
import { plural } from "../lib/format";

/** What the server loaded from the schedule file, including the records it had to fix or drop. */
export function ScheduleNotes({ dataset }: { dataset: DatasetSummary }) {
  const loaded = `${plural(dataset.flights, "flight")} between ${plural(dataset.airports, "airport")}`;
  if (dataset.issues.length === 0) return <p>Schedule data: {loaded}.</p>;

  return (
    <details>
      <summary className="cursor-pointer">
        Schedule data: {loaded}. {plural(dataset.issues.length, "note")} from loading the file.
      </summary>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
        {dataset.issues.map((issue) => (
          <li key={`${issue.record}-${issue.message}`}>{describe(issue)}</li>
        ))}
      </ul>
    </details>
  );
}

function describe(issue: DataIssue): string {
  const verb = issue.severity === "error" ? "Skipped" : "Kept";
  return `${verb} ${issue.record}: ${issue.message}`;
}
