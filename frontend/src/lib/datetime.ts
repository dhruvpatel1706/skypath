/*
 * The API sends times as ISO strings carrying the airport's own UTC offset, for
 * example 2024-03-15T21:00:00+11:00. Everything here reads the wall-clock part
 * of that string as written, so a time never shifts into the browser's zone.
 */

const LOCALE = "en-US";
const ISO_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const timeFormat = new Intl.DateTimeFormat(LOCALE, {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});
const dayFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const longDateFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const monthDayFormat = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

interface WallClock {
  /** Milliseconds since the epoch if the wall-clock reading were UTC. */
  clock: number;
  /** Same, for midnight at the start of that calendar day. */
  day: number;
  offset: string;
}

function parse(iso: string): WallClock {
  const match = ISO_DATE_TIME.exec(iso);
  if (!match) throw new Error(`Not an ISO date-time with a UTC offset: ${iso}`);
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  return {
    clock: Date.UTC(year, month - 1, day, hour, minute),
    day: Date.UTC(year, month - 1, day),
    offset: match[6] ?? "Z",
  };
}

/** "9:45 AM" */
export function formatTime(iso: string): string {
  return timeFormat.format(parse(iso).clock);
}

/** "Fri, Mar 15" for either a date-time or a plain date. */
export function formatDay(iso: string): string {
  return dayFormat.format(dayOf(iso));
}

/** "Fri, Mar 15, 2024" */
export function formatLongDate(isoDate: string): string {
  return longDateFormat.format(dayOf(isoDate));
}

/** Calendar days between two local readings: 1 when `later` falls on the next date. */
export function dayOffset(earlier: string, later: string): number {
  return Math.round((parse(later).day - parse(earlier).day) / MS_PER_DAY);
}

/** True when the local clock at arrival reads the same as or earlier than at departure. */
export function arrivesEarlierOnTheClock(departure: string, arrival: string): boolean {
  return parse(arrival).clock <= parse(departure).clock;
}

/** "UTC-7", "UTC+5:30", "UTC" */
export function formatUtcOffset(iso: string): string {
  const { offset } = parse(iso);
  if (offset === "Z" || offset === "+00:00" || offset === "-00:00") return "UTC";
  const sign = offset[0];
  const [hours = "00", minutes = "00"] = offset.slice(1).split(":");
  return `UTC${sign}${Number(hours)}${minutes === "00" ? "" : `:${minutes}`}`;
}

export function isRealDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function dayOf(iso: string): number {
  const match = ISO_DATE.exec(iso);
  if (!match) return parse(iso).day;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, day);
}

/** "Mar 15 to Mar 16, 2024", or "Mar 15, 2024" when both ends are the same day. */
export function formatDateRange(first: string, last: string): string {
  const end = dateFormat.format(dayOf(last));
  if (first === last) return end;
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const start = (sameYear ? monthDayFormat : dateFormat).format(dayOf(first));
  return `${start} to ${end}`;
}
