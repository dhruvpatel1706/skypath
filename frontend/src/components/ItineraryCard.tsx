import { Fragment, useId } from "react";
import type { Airport, Itinerary, Layover, Segment } from "../api/types";
import {
  arrivesEarlierOnTheClock,
  dayOffset,
  formatDay,
  formatTime,
  formatUtcOffset,
} from "../lib/datetime";
import { formatDuration, formatPrice, formatStops } from "../lib/format";
import { ArrowRightIcon } from "./icons";

export function ItineraryCard({ itinerary }: { itinerary: Itinerary }) {
  const headingId = useId();
  const first = itinerary.segments[0];
  const last = itinerary.segments.at(-1);
  if (!first || !last) return null;

  const start = itinerary.departureTime;
  const end = itinerary.arrivalTime;
  const via = itinerary.layovers.map((layover) => layover.airport.code).join(", ");
  const stops = formatStops(itinerary.stops);
  const duration = formatDuration(itinerary.totalDurationMinutes);
  const arrivalDay = dayOffset(start, end) === 0 ? "" : ` on ${formatDay(end)}`;
  const summary =
    `${first.origin.code} to ${last.destination.code}, departs ${formatTime(start)}, ` +
    `arrives ${formatTime(end)}${arrivalDay}, ${duration}, ${via ? `${stops} in ${via}` : stops}`;

  return (
    <li>
      <article aria-labelledby={headingId} className="overflow-hidden rounded-2xl bg-surface">
        <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 p-4 sm:px-6 sm:py-5">
          <h3 id={headingId} className="sr-only">
            {summary}
          </h3>
          <div aria-hidden="true" className="flex min-w-0 grow items-center gap-3 sm:gap-5">
            <Endpoint time={start} airport={first.origin} start={start} />
            <div className="flex min-w-16 grow flex-col items-center gap-1 text-sm text-muted">
              <span>{duration}</span>
              <span className="flex w-full items-center gap-1">
                <span className="h-px grow bg-line" />
                <ArrowRightIcon />
              </span>
              <span>{via ? `${stops} · ${via}` : stops}</span>
            </div>
            <Endpoint time={end} airport={last.destination} start={start} />
          </div>
          <p className="ml-auto flex flex-col items-end">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatPrice(itinerary.totalPrice)}
            </span>
            <span className="text-sm text-muted">total</span>
          </p>
        </header>

        <ol className="border-t border-line text-[15px]">
          {itinerary.segments.map((segment, index) => {
            const layover = itinerary.layovers[index];
            return (
              <Fragment key={segment.flightNumber}>
                <SegmentRow segment={segment} start={start} />
                {layover && <LayoverRow layover={layover} />}
              </Fragment>
            );
          })}
        </ol>

        {arrivesEarlierOnTheClock(start, end) && (
          <p className="border-t border-line px-4 py-3 text-sm text-muted sm:px-6">
            Lands earlier on the local clock than it takes off, because of the time difference
            between the two airports. The trip still takes {duration}.
          </p>
        )}
      </article>
    </li>
  );
}

function Endpoint({ time, airport, start }: { time: string; airport: Airport; start: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">
        {formatTime(time)}
        <DayShift start={start} time={time} />
      </span>
      <span className="text-sm text-muted">
        <span className="font-medium text-ink">{airport.code}</span> {airport.city}
      </span>
    </div>
  );
}

function SegmentRow({ segment, start }: { segment: Segment; start: string }) {
  const carrier = [segment.airline, segment.aircraft].filter(Boolean).join(" · ");
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:px-6">
      <p className="col-span-2 font-medium sm:col-span-1">{segment.flightNumber}</p>
      <div className="flex flex-col gap-1">
        <Stop label="Departs" time={segment.departureTime} airport={segment.origin} start={start} />
        <Stop
          label="Arrives"
          time={segment.arrivalTime}
          airport={segment.destination}
          start={start}
        />
        {carrier && <p className="text-sm text-muted">{carrier}</p>}
      </div>
      <p className="text-muted tabular-nums">
        <span className="sr-only">Flight time </span>
        {formatDuration(segment.durationMinutes)}
      </p>
    </li>
  );
}

function Stop({
  label,
  time,
  airport,
  start,
}: {
  label: string;
  time: string;
  airport: Airport;
  start: string;
}) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="sr-only">{label}</span>
      <span className="w-24 shrink-0 whitespace-nowrap tabular-nums">
        <time dateTime={time}>{formatTime(time)}</time>
        <DayShift start={start} time={time} />
      </span>
      <span className="font-medium">{airport.code}</span>
      <span>{airport.city}</span>
      <span className="text-sm text-muted">{formatUtcOffset(time)}</span>
    </p>
  );
}

function LayoverRow({ layover }: { layover: Layover }) {
  const international = layover.type === "international";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-fill px-4 py-2.5 sm:px-6">
      <span>
        <span className="font-medium">{formatDuration(layover.durationMinutes)} layover</span> in{" "}
        {layover.airport.city} ({layover.airport.code})
      </span>
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          international ? "bg-accent/10 text-link" : "bg-fill-strong text-muted"
        }`}
      >
        {international ? "International connection" : "Domestic connection"}
      </span>
    </li>
  );
}

// "+1" after a time that falls on a different date than the one the trip starts on.
function DayShift({ start, time }: { start: string; time: string }) {
  const days = dayOffset(start, time);
  if (days === 0) return null;
  const label = `${days > 0 ? "+" : "-"}${Math.abs(days)}`;
  return (
    <sup className="ml-0.5 text-xs font-medium text-link" title={formatDay(time)}>
      {label}
      <span className="sr-only"> ({formatDay(time)})</span>
    </sup>
  );
}
