import type { Itinerary } from "../api/types";

export type SortKey = "duration" | "price" | "departure";
export type StopsFilter = "any" | 0 | 1 | 2;

export const STOP_COUNTS = [0, 1, 2] as const;

export function countByStops(itineraries: readonly Itinerary[]): Record<0 | 1 | 2, number> {
  const counts = { 0: 0, 1: 0, 2: 0 };
  for (const itinerary of itineraries) {
    if (itinerary.stops === 0 || itinerary.stops === 1 || itinerary.stops === 2) {
      counts[itinerary.stops] += 1;
    }
  }
  return counts;
}

/**
 * The API already returns itineraries shortest first, so "duration" keeps that
 * order as is. The other sorts are stable, which leaves ties in shortest-first order.
 */
export function arrange(
  itineraries: readonly Itinerary[],
  sort: SortKey,
  stops: StopsFilter,
): Itinerary[] {
  const shown =
    stops === "any" ? [...itineraries] : itineraries.filter((item) => item.stops === stops);
  if (sort === "price") return shown.sort((a, b) => a.totalPrice - b.totalPrice);
  if (sort === "departure") {
    return shown.sort((a, b) => Date.parse(a.departureTime) - Date.parse(b.departureTime));
  }
  return shown;
}
