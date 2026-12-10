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
import { ArrowRightIcon, ClockIcon } from "./icons";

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
      <article
        aria-labelledby={headingId}
        className="overflow-hidden rounded-xl border border-line bg-surface shadow-xs"
      >
        <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 p-4 sm:p-5">
          <h3 id={headingId} className="sr-only">
            {summary}
          </h3>
          <div aria-hidden="true" className="flex min-w-0 grow items-center gap-3 sm:gap-5">
            <Endpoint time={start} airport={first.origin} start={start} />
            <div className="flex min-w-16 grow flex-col items-center gap-1 text-sm text-muted">
              <span>{duration}</span>
              <span className="flex w-full items-center gap-1">
                <span className="h-px grow bg-line-strong" />
                <ArrowRightIcon />
              </span>
              <span>
                {stops}
                {via && (
                  <>
                    {" · "}
                    <span className="font-mono">{via}</span>
                  </>
                )}
              </span>
            </div>
            <Endpoint time={end} airport={last.destination} start={start} />
          </div>
          <p className="ml-auto flex flex-col items-end">
            <span className="font-mono text-2xl font-semibold">
              {formatPrice(itinerary.totalPrice)}
            </span>
            <span className="text-sm text-muted">total</span>
          </p>
        </header>

        <ol className="border-t border-line text-sm">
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
          <p className="border-t border-line px-4 py-3 text-sm text-muted sm:px-5">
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
      <span className="font-mono text-xl font-semibold whitespace-nowrap sm:text-2xl">
        {formatTime(time)}
        <DayShift start={start} time={time} />
      </span>
      <span className="text-sm text-muted">
        <span className="font-mono font-medium text-ink">{airport.code}</span> {airport.city}
      </span>
    </div>
  );
}

function SegmentRow({ segment, start }: { segment: Segment; start: string }) {
  const carrier = [segment.airline, segment.aircraft].filter(Boolean).join(" · ");
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:px-5">
      <p className="col-span-2 font-mono font-medium sm:col-span-1">{segment.flightNumber}</p>
      <div className="flex flex-col gap-1">
        <Stop label="Departs" time={segment.departureTime} airport={segment.origin} start={start} />
        <Stop
          label="Arrives"
          time={segment.arrivalTime}
          airport={segment.destination}
          start={start}
        />
        {carrier && <p className="text-muted">{carrier}</p>}
      </div>
      <p className="text-muted">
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
      <span className="w-24 shrink-0 font-mono font-medium whitespace-nowrap">
        <time dateTime={time}>{formatTime(time)}</time>
        <DayShift start={start} time={time} />
      </span>
      <span className="font-mono font-medium">{airport.code}</span>
      <span>{airport.city}</span>
      <span className="text-muted">{formatUtcOffset(time)}</span>
    </p>
  );
}

function LayoverRow({ layover }: { layover: Layover }) {
  const international = layover.type === "international";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-dashed border-line bg-sunken px-4 py-2 sm:px-5">
      <ClockIcon className="shrink-0 text-base text-muted" />
      <span>
        <span className="font-medium">{formatDuration(layover.durationMinutes)} layover</span> in{" "}
        {layover.airport.city} (<span className="font-mono">{layover.airport.code}</span>)
      </span>
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
          international ? "bg-intl-soft text-intl" : "border border-line-strong text-muted"
        }`}
      >
        {international ? "International connection" : "Domestic connection"}
      </span>
    </li>
  );
}

/** A small "+1" after a time that falls on a later (or earlier) date than the trip starts. */
function DayShift({ start, time }: { start: string; time: string }) {
  const days = dayOffset(start, time);
  if (days === 0) return null;
  const label = `${days > 0 ? "+" : "-"}${Math.abs(days)}`;
  return (
    <sup className="ml-0.5 text-xs font-medium text-intl" title={formatDay(time)}>
      {label}
      <span className="sr-only"> ({formatDay(time)})</span>
    </sup>
  );
}
