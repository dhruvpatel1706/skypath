import { expect, test, type Page } from "@playwright/test";

const DATE = "2024-03-15";

const from = (page: Page) => page.getByRole("combobox", { name: "From" });
const to = (page: Page) => page.getByRole("combobox", { name: "To" });
const searchButton = (page: Page) => page.getByRole("button", { name: "Search", exact: true });
const cards = (page: Page) => page.getByRole("article");

async function openApp(page: Page) {
  await page.goto("/");
  // The date field fills in once the schedule has loaded.
  await expect(page.getByLabel("Departure date")).toHaveValue(DATE);
}

async function search(page: Page, origin: string, destination: string) {
  await openApp(page);
  await from(page).fill(origin);
  await to(page).fill(destination);
  await to(page).press("Escape");
  await searchButton(page).click();
}

function minutes(duration: string): number {
  const hours = /(\d+)h/.exec(duration)?.[1] ?? "0";
  const mins = /(\d+)m/.exec(duration)?.[1] ?? "0";
  return Number(hours) * 60 + Number(mins);
}

test.describe("the six searches from the brief", () => {
  test("JFK to LAX finds nonstop and connecting itineraries, shortest first", async ({ page }) => {
    await search(page, "JFK", "LAX");

    await expect(
      page.getByRole("heading", {
        name: "27 itineraries from New York (JFK) to Los Angeles (LAX)",
      }),
    ).toBeVisible();
    await expect(cards(page)).toHaveCount(27);
    await expect(page).toHaveURL(new RegExp(`origin=JFK&destination=LAX&date=${DATE}$`));
    await expect(page.getByText("Nonstop 3")).toBeVisible();
    await expect(page.getByText("1 stop 14")).toBeVisible();
    await expect(page.getByText("2 stops 10")).toBeVisible();

    const summaries = await cards(page).getByRole("heading").allTextContents();
    const durations = summaries.map((summary) => minutes(summary.split(", ")[3] ?? ""));
    expect(durations[0]).toBe(375);
    expect(durations).toEqual([...durations].sort((a, b) => a - b));
  });

  test("SFO to NRT allows a 90 minute international connection", async ({ page }) => {
    await search(page, "SFO", "NRT");

    await expect(cards(page)).toHaveCount(6);
    const viaLosAngeles = cards(page).filter({ hasText: "SP998" }).filter({ hasText: "SP500" });
    await expect(viaLosAngeles).toHaveCount(1);
    await expect(viaLosAngeles).toContainText("1h 30m layover in Los Angeles (LAX)");
    await expect(viaLosAngeles).toContainText("International connection");
    await expect(viaLosAngeles.getByRole("heading")).toHaveText(
      "SFO to NRT, departs 8:00 AM, arrives 3:00 PM on Sat, Mar 16, 15h, 1 stop in LAX",
    );
  });

  test("BOS to SEA has no nonstop, only connections", async ({ page }) => {
    await search(page, "BOS", "SEA");

    await expect(cards(page)).toHaveCount(13);
    await expect(page.getByRole("radio", { name: "Nonstop 0" })).toBeDisabled();
    await expect(cards(page).first().getByRole("heading")).toHaveText(
      "BOS to SEA, departs 8:00 AM, arrives 3:30 PM, 10h 30m, 1 stop in DEN",
    );
  });

  test("JFK to JFK is stopped by the form", async ({ page }) => {
    await search(page, "JFK", "JFK");

    await expect(
      page.getByText("Origin and destination need to be different airports."),
    ).toBeVisible();
    await expect(to(page)).toBeFocused();
    await expect(cards(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/origin=/);
  });

  test("XXX to LAX gets a clear message on the field", async ({ page }) => {
    await search(page, "XXX", "LAX");

    await expect(
      page.getByText("XXX isn't in the schedule. Pick an airport from the list."),
    ).toBeVisible();
    await expect(from(page)).toBeFocused();
    await expect(cards(page)).toHaveCount(0);
  });

  test("SYD to LAX lands earlier on the clock than it left", async ({ page }) => {
    await search(page, "SYD", "LAX");

    await expect(cards(page)).toHaveCount(2);
    await expect(cards(page).first().getByRole("heading")).toHaveText(
      "SYD to LAX, departs 9:00 PM, arrives 6:00 PM, 15h, Nonstop",
    );
    await expect(cards(page).first()).toContainText("Lands earlier on the local clock");
  });
});

test.describe("using the page", () => {
  test("airports can be picked from the suggestions with the keyboard", async ({ page }) => {
    await openApp(page);

    await from(page).click();
    await page.keyboard.type("new");
    await expect(page.getByRole("option")).toHaveCount(3);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(from(page)).toHaveValue("JFK");

    await to(page).click();
    await page.keyboard.type("los");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(to(page)).toHaveValue("LAX");

    await page.keyboard.press("Enter");
    await expect(cards(page)).toHaveCount(27);
  });

  test("an airport can be picked with a click or tap", async ({ page }) => {
    await openApp(page);

    await from(page).fill("tok");
    await page.getByRole("option", { name: /NRT/ }).click();
    await expect(from(page)).toHaveValue("NRT");
    await expect(page.getByRole("option")).toHaveCount(0);
  });

  test("the sort menu and the stop filter rearrange the list", async ({ page }) => {
    await search(page, "JFK", "LAX");
    await expect(cards(page)).toHaveCount(27);

    const response = await page.request.get(`/api/search?origin=JFK&destination=LAX&date=${DATE}`);
    const { itineraries } = (await response.json()) as {
      itineraries: { totalPrice: number; stops: number }[];
    };
    const cheapest = Math.min(...itineraries.map((itinerary) => itinerary.totalPrice));

    const sort = page.getByRole("combobox", { name: "Sort by" });
    await sort.click();
    await page.getByRole("option", { name: "Lowest price" }).click();
    await expect(sort).toHaveText("Lowest price");
    await expect(cards(page).first()).toContainText(`$${cheapest}`);

    await sort.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("option", { name: "Lowest price" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(sort).toHaveText("Shortest trip");

    await page.getByText("Nonstop 3").click();
    await expect(cards(page)).toHaveCount(3);
    await page.getByText("2 stops 10").click();
    await expect(cards(page)).toHaveCount(10);
  });

  test("a link with a search in it runs that search, and Back returns to it", async ({ page }) => {
    await page.goto(`/?origin=BOS&destination=SEA&date=${DATE}`);
    await expect(cards(page)).toHaveCount(13);
    await expect(from(page)).toHaveValue("BOS");

    await from(page).fill("JFK");
    await to(page).fill("LAX");
    await to(page).press("Escape");
    await searchButton(page).click();
    await expect(cards(page)).toHaveCount(27);

    await page.goBack();
    await expect(cards(page)).toHaveCount(13);
    await expect(from(page)).toHaveValue("BOS");
  });

  test("a date outside the schedule gets an empty state with a way out", async ({ page }) => {
    await page.goto("/?origin=JFK&destination=LAX&date=2024-03-20");

    await expect(page.getByRole("heading", { name: "No itineraries found" })).toBeVisible();
    await expect(page.getByText("The schedule only has departures from Mar 15")).toBeVisible();

    await page.getByRole("button", { name: "Search Fri, Mar 15 instead" }).click();
    await expect(cards(page)).toHaveCount(27);
  });

  test("a failed request shows an error and can be retried", async ({ page }) => {
    await page.route("**/api/search**", (route) => route.abort());
    await search(page, "JFK", "LAX");

    const alert = page.getByRole("alert").filter({ hasText: "We couldn't complete that search" });
    await expect(alert).toBeVisible();

    await page.unroute("**/api/search**");
    await alert.getByRole("button", { name: "Try again" }).click();
    await expect(cards(page)).toHaveCount(27);
  });

  test("nothing overflows sideways", async ({ page }) => {
    await page.goto(`/?origin=BOS&destination=SEA&date=${DATE}`);
    await expect(cards(page)).toHaveCount(13);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
});
