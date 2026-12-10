import { describe, expect, it } from "vitest";
import { readSearchParams, toSearchString } from "./searchUrl";

describe("search parameters in the address bar", () => {
  it("round-trips a query", () => {
    const query = { origin: "JFK", destination: "LAX", date: "2024-03-15" };
    expect(toSearchString(query)).toBe("?origin=JFK&destination=LAX&date=2024-03-15");
    expect(readSearchParams(toSearchString(query))).toEqual(query);
  });

  it("tidies up hand-typed values", () => {
    expect(readSearchParams("?origin=%20jfk&destination=lax&date=2024-03-15%20")).toEqual({
      origin: "JFK",
      destination: "LAX",
      date: "2024-03-15",
    });
  });

  it("returns empty fields for whatever is missing", () => {
    expect(readSearchParams("?origin=BOS")).toEqual({ origin: "BOS", destination: "", date: "" });
    expect(readSearchParams("")).toEqual({ origin: "", destination: "", date: "" });
  });
});
