import { useCallback, useEffect, useState } from "react";
import { fetchAirports, fetchDataset } from "../api/client";
import type { Airport, DatasetSummary } from "../api/types";

export type Schedule =
  | { status: "loading" }
  | { status: "ready"; airports: Airport[]; dataset: DatasetSummary }
  | { status: "unavailable" };

const LOADING: Schedule = { status: "loading" };

/** Airports and dataset summary, loaded once. `reload` tries again after a failure. */
export function useSchedule(): { schedule: Schedule; reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; schedule: Schedule } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchAirports(controller.signal), fetchDataset(controller.signal)]).then(
      ([airports, dataset]) => {
        if (controller.signal.aborted) return;
        setLoaded({ attempt, schedule: { status: "ready", airports, dataset } });
      },
      () => {
        if (controller.signal.aborted) return;
        setLoaded({ attempt, schedule: { status: "unavailable" } });
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return { schedule: loaded?.attempt === attempt ? loaded.schedule : LOADING, reload };
}
