import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DATE_LINE, DIRECT, ONE_STOP, OVERNIGHT } from "../test/fixtures";
import { ItineraryCard } from "./ItineraryCard";

function renderCard(itinerary: typeof DIRECT) {
  render(
    <ol>
      <ItineraryCard itinerary={itinerary} />
    </ol>,
  );
  return within(screen.getByRole("article"));
}

describe("ItineraryCard", () => {
  it("summarizes a nonstop flight", () => {
    const card = renderCard(DIRECT);

    expect(
      card.getByRole("heading", {
        name: "JFK to LAX, departs 8:30 AM, arrives 11:45 AM, 6h 15m, Nonstop",
      }),
    ).toBeInTheDocument();
    expect(card.getByText("$299")).toBeInTheDocument();
    expect(card.getByText("SP101")).toBeInTheDocument();
    expect(card.getByText("SkyPath Airways · A321")).toBeInTheDocument();
    expect(card.queryByText(/layover/)).not.toBeInTheDocument();
  });

  it("lists each segment with its local times and the layover between them", () => {
    const card = renderCard(ONE_STOP);

    expect(
      card.getByRole("heading", {
        name: "JFK to LAX, departs 7:00 AM, arrives 11:30 AM, 7h 30m, 1 stop in ORD",
      }),
    ).toBeInTheDocument();
    expect(card.getByText("$414")).toBeInTheDocument();

    const rows = card.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    const [outbound, layover, onward] = rows.map((row) => row.textContent);
    expect(outbound).toContain("SP110");
    expect(outbound).toContain("7:00 AMJFKNew YorkUTC-4");
    expect(outbound).toContain("8:30 AMORDChicagoUTC-5");
    expect(layover).toContain("45m layover in Chicago (ORD)");
    expect(layover).toContain("Domestic connection");
    expect(onward).toContain("SP120");
    expect(onward).toContain("11:30 AMLAXLos AngelesUTC-7");
  });

  it("marks times that fall on a later date and labels an international connection", () => {
    const card = renderCard(OVERNIGHT);

    expect(
      card.getByRole("heading", {
        name: "LAX to NRT, departs 4:00 PM, arrives 8:00 AM on Sun, Mar 17, 24h, 1 stop in LHR",
      }),
    ).toBeInTheDocument();
    expect(card.getByText("International connection")).toBeInTheDocument();

    const rows = card.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows[0]).toContain("9:30 AM+1 (Sat, Mar 16)LHR");
    expect(rows[2]).toContain("8:00 AM+2 (Sun, Mar 17)NRT");
  });

  it("explains an arrival that reads earlier than the departure", () => {
    const card = renderCard(DATE_LINE);

    expect(
      card.getByRole("heading", {
        name: "SYD to LAX, departs 9:00 PM, arrives 6:00 PM, 15h, Nonstop",
      }),
    ).toBeInTheDocument();
    expect(card.getByText(/Lands earlier on the local clock than it takes off/)).toHaveTextContent(
      "The trip still takes 15h.",
    );
  });

  it("leaves that note off an ordinary flight", () => {
    const card = renderCard(DIRECT);
    expect(card.queryByText(/Lands earlier/)).not.toBeInTheDocument();
  });
});
