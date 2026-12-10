import { describe, expect, it } from "vitest";
import { AIRPORTS, JFK, LAX, LHR, NRT } from "../test/fixtures";
import { airportLabel, findAirport, looksLikeCode, matchAirports, normalizeCode } from "./airports";

const codes = (text: string) => matchAirports(AIRPORTS, text).map((airport) => airport.code);

describe("matchAirports", () => {
  it("returns every airport for an empty query", () => {
    expect(codes("")).toEqual(["JFK", "LAX", "LHR", "NRT", "ORD", "SYD"]);
    expect(codes("   ")).toHaveLength(AIRPORTS.length);
  });

  it("puts code matches ahead of city and name matches", () => {
    expect(codes("l")).toEqual(["LAX", "LHR"]);
    expect(codes("s")).toEqual(["SYD"]);
    expect(codes("n")).toEqual(["NRT", "JFK"]);
  });

  it("matches the start of any word, so a letter buried in a name is not a hit", () => {
    expect(codes("kennedy")).toEqual(["JFK"]);
    expect(codes("hare")).toEqual(["ORD"]);
    expect(codes("inter")).toEqual(["JFK", "LAX", "NRT", "ORD"]);
    expect(codes("ational")).toEqual([]);
  });

  it("finds an airport by city or by name, in any letter case", () => {
    expect(codes("tokyo")).toEqual(["NRT"]);
    expect(codes("NEW y")).toEqual(["JFK"]);
    expect(codes("heathrow")).toEqual(["LHR"]);
  });

  it("returns nothing when no airport matches", () => {
    expect(codes("xxx")).toEqual([]);
  });
});

describe("code helpers", () => {
  it("trims and upper-cases what was typed", () => {
    expect(normalizeCode("  jfk ")).toBe("JFK");
  });

  it("recognizes a 3-letter code", () => {
    expect(looksLikeCode("jfk")).toBe(true);
    expect(looksLikeCode("JF")).toBe(false);
    expect(looksLikeCode("JFK1")).toBe(false);
    expect(looksLikeCode("New York")).toBe(false);
  });

  it("looks an airport up by code", () => {
    expect(findAirport(AIRPORTS, " lax")?.city).toBe("Los Angeles");
    expect(findAirport(AIRPORTS, "XXX")).toBeUndefined();
  });
});

describe("airportLabel", () => {
  it("puts the city in front of the airport's name", () => {
    expect(airportLabel(NRT)).toBe("Tokyo · Narita International");
    expect(airportLabel(JFK)).toBe("New York · John F. Kennedy International");
  });

  it("leaves the city off when the name already says it", () => {
    expect(airportLabel(LAX)).toBe("Los Angeles International");
    expect(airportLabel(LHR)).toBe("London Heathrow");
  });
});
