import type {
  Airport,
  DatasetSummary,
  Itinerary,
  Layover,
  SearchResponse,
  Segment,
} from "../api/types";

export const JFK: Airport = {
  code: "JFK",
  name: "John F. Kennedy International",
  city: "New York",
  country: "US",
  timezone: "America/New_York",
};
export const ORD: Airport = {
  code: "ORD",
  name: "O'Hare International",
  city: "Chicago",
  country: "US",
  timezone: "America/Chicago",
};
export const LAX: Airport = {
  code: "LAX",
  name: "Los Angeles International",
  city: "Los Angeles",
  country: "US",
  timezone: "America/Los_Angeles",
};
export const LHR: Airport = {
  code: "LHR",
  name: "London Heathrow",
  city: "London",
  country: "GB",
  timezone: "Europe/London",
};
export const NRT: Airport = {
  code: "NRT",
  name: "Narita International",
  city: "Tokyo",
  country: "JP",
  timezone: "Asia/Tokyo",
};
export const SYD: Airport = {
  code: "SYD",
  name: "Sydney Kingsford Smith",
  city: "Sydney",
  country: "AU",
  timezone: "Australia/Sydney",
};

export const AIRPORTS: Airport[] = [JFK, LAX, LHR, NRT, ORD, SYD];

export const DATASET: DatasetSummary = {
  airports: 25,
  flights: 302,
  departureDates: { first: "2024-03-15", last: "2024-03-16" },
  issues: [
    {
      severity: "error",
      record: "flight SP995",
      message: "unknown origin airport 'JKF' (same letters as JFK)",
    },
    {
      severity: "warning",
      record: "flight SP996",
      message: "price was the text '99', read as 99.00",
    },
  ],
};

export function segment(overrides: Partial<Segment> = {}): Segment {
  return {
    flightNumber: "SP101",
    airline: "SkyPath Airways",
    aircraft: "A321",
    origin: JFK,
    destination: LAX,
    departureTime: "2024-03-15T08:30:00-04:00",
    arrivalTime: "2024-03-15T11:45:00-07:00",
    durationMinutes: 375,
    price: 299,
    ...overrides,
  };
}

export function itinerary(segments: Segment[], layovers: Layover[] = []): Itinerary {
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last) throw new Error("An itinerary needs at least one segment");
  const flying = segments.reduce((sum, item) => sum + item.durationMinutes, 0);
  const waiting = layovers.reduce((sum, item) => sum + item.durationMinutes, 0);
  return {
    id: segments.map((item) => item.flightNumber).join("-"),
    stops: segments.length - 1,
    segments,
    layovers,
    departureTime: first.departureTime,
    arrivalTime: last.arrivalTime,
    totalDurationMinutes: flying + waiting,
    totalPrice: segments.reduce((sum, item) => sum + item.price, 0),
  };
}

export const DIRECT = itinerary([segment()]);

export const ONE_STOP = itinerary(
  [
    segment({
      flightNumber: "SP110",
      destination: ORD,
      departureTime: "2024-03-15T07:00:00-04:00",
      arrivalTime: "2024-03-15T08:30:00-05:00",
      durationMinutes: 150,
      price: 189,
    }),
    segment({
      flightNumber: "SP120",
      origin: ORD,
      departureTime: "2024-03-15T09:15:00-05:00",
      arrivalTime: "2024-03-15T11:30:00-07:00",
      durationMinutes: 255,
      price: 225,
    }),
  ],
  [{ airport: ORD, durationMinutes: 45, type: "domestic" }],
);

export const OVERNIGHT = itinerary(
  [
    segment({
      flightNumber: "SP998",
      origin: LAX,
      destination: LHR,
      departureTime: "2024-03-15T16:00:00-07:00",
      arrivalTime: "2024-03-16T09:30:00+00:00",
      durationMinutes: 630,
      price: 95,
    }),
    segment({
      flightNumber: "SP500",
      origin: LHR,
      destination: NRT,
      departureTime: "2024-03-16T11:00:00+00:00",
      arrivalTime: "2024-03-17T08:00:00+09:00",
      durationMinutes: 720,
      price: 849,
    }),
  ],
  [{ airport: LHR, durationMinutes: 90, type: "international" }],
);

export const DATE_LINE = itinerary([
  segment({
    flightNumber: "SP541",
    origin: SYD,
    destination: LAX,
    departureTime: "2024-03-15T21:00:00+11:00",
    arrivalTime: "2024-03-15T18:00:00-07:00",
    durationMinutes: 900,
    price: 1049,
  }),
]);

export function searchResponse(
  itineraries: Itinerary[],
  overrides: Partial<SearchResponse> = {},
): SearchResponse {
  return {
    origin: JFK,
    destination: LAX,
    date: "2024-03-15",
    count: itineraries.length,
    itineraries,
    ...overrides,
  };
}
