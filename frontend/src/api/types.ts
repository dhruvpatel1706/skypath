export interface Airport {
  code: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
}

export type ConnectionType = "domestic" | "international";

export interface Segment {
  flightNumber: string;
  airline: string | null;
  aircraft: string | null;
  origin: Airport;
  destination: Airport;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  price: number;
}

export interface Layover {
  airport: Airport;
  durationMinutes: number;
  type: ConnectionType;
}

export interface Itinerary {
  id: string;
  stops: number;
  segments: Segment[];
  layovers: Layover[];
  departureTime: string;
  arrivalTime: string;
  totalDurationMinutes: number;
  totalPrice: number;
}

export interface SearchResponse {
  origin: Airport;
  destination: Airport;
  date: string;
  count: number;
  itineraries: Itinerary[];
}

export interface DateRange {
  first: string;
  last: string;
}

export interface DataIssue {
  severity: "error" | "warning";
  record: string;
  message: string;
}

export interface DatasetSummary {
  airports: number;
  flights: number;
  departureDates: DateRange | null;
  issues: DataIssue[];
}

export interface SearchQuery {
  origin: string;
  destination: string;
  date: string;
}

export type SearchField = keyof SearchQuery;
