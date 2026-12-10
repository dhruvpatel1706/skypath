import { describe, expect, it } from "vitest";
import { AIRPORTS } from "../test/fixtures";
import { validateSearch } from "./validation";

const valid = { origin: "JFK", destination: "LAX", date: "2024-03-15" };

describe("validateSearch", () => {
  it("returns a normalized query when everything is fine", () => {
    const result = validateSearch(
      { origin: " jfk", destination: "lax ", date: "2024-03-15" },
      AIRPORTS,
    );
    expect(result).toEqual({ ok: true, query: valid });
  });

  it("asks for every missing field and points at the first one", () => {
    const result = validateSearch({ origin: "", destination: " ", date: "" }, AIRPORTS);
    expect(result).toEqual({
      ok: false,
      firstInvalid: "origin",
      errors: {
        origin: "Enter where you're flying from.",
        destination: "Enter where you're flying to.",
        date: "Choose a departure date.",
      },
    });
  });

  it("rejects text that is not a 3-letter code", () => {
    const result = validateSearch({ ...valid, origin: "New York" }, AIRPORTS);
    expect(result).toMatchObject({
      ok: false,
      errors: { origin: "Use a 3-letter airport code, like JFK." },
    });
  });

  it("rejects a code that is not in the schedule", () => {
    const result = validateSearch({ ...valid, origin: "XXX" }, AIRPORTS);
    expect(result).toMatchObject({
      ok: false,
      firstInvalid: "origin",
      errors: { origin: "XXX isn't in the schedule. Pick an airport from the list." },
    });
  });

  it("leaves unknown codes to the server while the airport list is unavailable", () => {
    expect(validateSearch({ ...valid, origin: "XXX" }, null)).toMatchObject({ ok: true });
  });

  it("rejects the same airport at both ends", () => {
    const result = validateSearch({ ...valid, destination: "jfk" }, AIRPORTS);
    expect(result).toEqual({
      ok: false,
      firstInvalid: "destination",
      errors: { destination: "Origin and destination need to be different airports." },
    });
  });

  it("rejects a date that does not exist", () => {
    const result = validateSearch({ ...valid, date: "2024-02-30" }, AIRPORTS);
    expect(result).toMatchObject({
      ok: false,
      firstInvalid: "date",
      errors: { date: "Enter a real date as YYYY-MM-DD, for example 2024-03-15." },
    });
  });
});
