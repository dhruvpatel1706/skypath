import { describe, expect, it } from "vitest";
import { formatDuration, formatPrice, formatStops, plural } from "./format";

describe("formatPrice", () => {
  it("drops the cents only when there are none", () => {
    expect(formatPrice(414)).toBe("$414");
    expect(formatPrice(289.5)).toBe("$289.50");
    expect(formatPrice(1049)).toBe("$1,049");
  });
});

describe("formatDuration", () => {
  it.each([
    [45, "45m"],
    [60, "1h"],
    [450, "7h 30m"],
    [900, "15h"],
    [0, "0m"],
  ])("%i minutes reads as %s", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe("formatStops", () => {
  it("names each stop count", () => {
    expect([0, 1, 2].map(formatStops)).toEqual(["Nonstop", "1 stop", "2 stops"]);
  });
});

describe("plural", () => {
  it("adds an s unless the count is one", () => {
    expect(plural(1, "itinerary", "itineraries")).toBe("1 itinerary");
    expect(plural(27, "itinerary", "itineraries")).toBe("27 itineraries");
    expect(plural(0, "note")).toBe("0 notes");
  });
});
