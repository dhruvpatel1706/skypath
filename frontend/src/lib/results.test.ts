import { describe, expect, it } from "vitest";
import { DIRECT, ONE_STOP, OVERNIGHT, itinerary, segment } from "../test/fixtures";
import { arrange, countByStops } from "./results";

const CHEAP_DIRECT = itinerary([
  segment({ flightNumber: "SP103", departureTime: "2024-03-15T19:30:00-04:00", price: 279 }),
]);
const fromServer = [DIRECT, CHEAP_DIRECT, ONE_STOP, OVERNIGHT];
const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe("countByStops", () => {
  it("counts itineraries per number of stops", () => {
    expect(countByStops(fromServer)).toEqual({ 0: 2, 1: 2, 2: 0 });
    expect(countByStops([])).toEqual({ 0: 0, 1: 0, 2: 0 });
  });
});

describe("arrange", () => {
  it("keeps the server order for the default sort", () => {
    expect(ids(arrange(fromServer, "duration", "any"))).toEqual(ids(fromServer));
  });

  it("sorts by price, cheapest first", () => {
    expect(ids(arrange(fromServer, "price", "any"))).toEqual([
      "SP103",
      "SP101",
      "SP110-SP120",
      "SP998-SP500",
    ]);
  });

  it("sorts by departure instant, earliest first", () => {
    expect(ids(arrange(fromServer, "departure", "any"))).toEqual([
      "SP110-SP120",
      "SP101",
      "SP998-SP500",
      "SP103",
    ]);
  });

  it("filters by number of stops", () => {
    expect(ids(arrange(fromServer, "duration", 0))).toEqual(["SP101", "SP103"]);
    expect(ids(arrange(fromServer, "price", 1))).toEqual(["SP110-SP120", "SP998-SP500"]);
    expect(arrange(fromServer, "duration", 2)).toEqual([]);
  });

  it("does not reorder the list it was given", () => {
    const original = [...fromServer];
    arrange(fromServer, "price", "any");
    expect(fromServer).toEqual(original);
  });
});
