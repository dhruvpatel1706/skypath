import { describe, expect, it, vi } from "vitest";
import {
  arrivesEarlierOnTheClock,
  dayOffset,
  formatDateRange,
  formatDay,
  formatLongDate,
  formatTime,
  formatUtcOffset,
  isRealDate,
} from "./datetime";

describe("formatTime", () => {
  it("shows the wall-clock time written in the string", () => {
    expect(formatTime("2024-03-15T08:30:00-04:00")).toBe("8:30 AM");
    expect(formatTime("2024-03-15T21:00:00+11:00")).toBe("9:00 PM");
    expect(formatTime("2024-03-16T00:05:00+09:00")).toBe("12:05 AM");
    expect(formatTime("2024-03-15T12:00:00Z")).toBe("12:00 PM");
  });

  it("does not depend on the time zone of the machine", () => {
    vi.stubEnv("TZ", "Pacific/Kiritimati");
    expect(formatTime("2024-03-15T23:30:00-07:00")).toBe("11:30 PM");
    expect(formatDay("2024-03-15T23:30:00-07:00")).toBe("Fri, Mar 15");
    vi.stubEnv("TZ", "Pacific/Pago_Pago");
    expect(formatTime("2024-03-15T00:10:00+11:00")).toBe("12:10 AM");
    expect(formatDay("2024-03-15T00:10:00+11:00")).toBe("Fri, Mar 15");
  });

  it("rejects a time without a UTC offset", () => {
    expect(() => formatTime("2024-03-15T08:30:00")).toThrow(/UTC offset/);
  });
});

describe("formatDay and formatLongDate", () => {
  it("accept a plain date", () => {
    expect(formatDay("2024-03-15")).toBe("Fri, Mar 15");
    expect(formatLongDate("2024-03-16")).toBe("Sat, Mar 16, 2024");
  });
});

describe("formatDateRange", () => {
  it("names the year once when both ends share it", () => {
    expect(formatDateRange("2024-03-15", "2024-03-16")).toBe("Mar 15 to Mar 16, 2024");
    expect(formatDateRange("2024-12-31", "2025-01-01")).toBe("Dec 31, 2024 to Jan 1, 2025");
  });

  it("collapses to one date when the range is a single day", () => {
    expect(formatDateRange("2024-03-15", "2024-03-15")).toBe("Mar 15, 2024");
  });
});

describe("dayOffset", () => {
  it("is zero on the same local date, even across time zones", () => {
    expect(dayOffset("2024-03-15T08:30:00-04:00", "2024-03-15T11:45:00-07:00")).toBe(0);
  });

  it("counts forward when the arrival date is later", () => {
    expect(dayOffset("2024-03-15T11:00:00-07:00", "2024-03-16T15:00:00+09:00")).toBe(1);
    expect(dayOffset("2024-03-15T16:00:00-07:00", "2024-03-17T09:00:00+09:00")).toBe(2);
    expect(dayOffset("2024-02-29T23:00:00-05:00", "2024-03-01T01:10:00-05:00")).toBe(1);
  });

  it("goes negative when the date line puts the arrival on the day before", () => {
    expect(dayOffset("2024-03-16T01:00:00+09:00", "2024-03-15T18:00:00-07:00")).toBe(-1);
  });
});

describe("arrivesEarlierOnTheClock", () => {
  it("spots an eastbound date line crossing", () => {
    expect(arrivesEarlierOnTheClock("2024-03-15T21:00:00+11:00", "2024-03-15T18:00:00-07:00")).toBe(
      true,
    );
  });

  it("is false for an ordinary flight", () => {
    expect(arrivesEarlierOnTheClock("2024-03-15T08:30:00-04:00", "2024-03-15T11:45:00-07:00")).toBe(
      false,
    );
  });
});

describe("formatUtcOffset", () => {
  it.each([
    ["2024-03-15T21:00:00+11:00", "UTC+11"],
    ["2024-03-15T18:00:00-07:00", "UTC-7"],
    ["2024-03-15T18:00:00+05:30", "UTC+5:30"],
    ["2024-03-15T18:00:00+00:00", "UTC"],
    ["2024-03-15T18:00:00Z", "UTC"],
  ])("%s reads as %s", (iso, expected) => {
    expect(formatUtcOffset(iso)).toBe(expected);
  });
});

describe("isRealDate", () => {
  it.each(["2024-03-15", "2024-02-29", "2023-12-31"])("accepts %s", (value) => {
    expect(isRealDate(value)).toBe(true);
  });

  it.each(["2023-02-29", "2024-13-01", "2024-04-31", "15/03/2024", "2024-3-5", ""])(
    "rejects %s",
    (value) => {
      expect(isRealDate(value)).toBe(false);
    },
  );
});
