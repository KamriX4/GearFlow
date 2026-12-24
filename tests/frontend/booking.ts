import { test as base, expect, type Page } from "@playwright/test";

export { expect };
export const friday = "2030-01-04";
export const monday = "2030-01-07";
export const full = ["08:00", "08:00", "11:00", "11:00", "14:30"];

class Calendar {
  days = new Map<string, string[]>();
  offline = false;
  posts: string[] = [];
  beforeRead = async (_date: string) => {};

  availability(date: string) {
    const slots = this.days.get(date) ?? [];
    return {
      isDayFull: slots.length >= 5,
      remainingDaily: Math.max(0, 5 - slots.length),
      fullSlots: [...new Set(slots)].filter(
        (time) =>
          slots.filter((s) => s === time).length >= (time === "14:30" ? 1 : 2),
      ),
    };
  }

  async attach(page: Page) {
    await page.context().route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      const method = request.method();
      // Only the browser can intercept API calls. Keep the Nuxt server out of the mock calendar.
      if (
        method === "GET" &&
        request.isNavigationRequest() &&
        url.origin === "http://localhost:3000" &&
        path === "/rezerwacja"
      )
        return route.continue({
          headers: { ...request.headers(), "x-booking-client-only": "1" },
        });
      if (method === "GET" && path === "/api/ServiceCategories")
        return route.fulfill({
          json: [
            {
              id: 1,
              slug: "serwis-olejowy",
              name: "Serwis olejowy",
              isActive: true,
            },
          ],
        });
      if (method === "GET" && path === "/api/Bookings/availability") {
        const date = url.searchParams.get("date")!;
        await this.beforeRead(date);
        if (this.offline) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({ json: this.availability(date) });
      }
      if (method === "POST" && path === "/api/Bookings") {
        const { preferredDate } = request.postDataJSON();
        this.posts.push(preferredDate);
        const date = preferredDate.slice(0, 10);
        const time = preferredDate.slice(11, 16);
        const current = this.availability(date);
        if (current.isDayFull || current.fullSlots.includes(time))
          return route.fulfill({
            status: 409,
            json: { message: "Termin już zajęty" },
          });
        this.days.set(date, [...(this.days.get(date) ?? []), time]);
        return route.fulfill({
          json: { id: this.posts.length, preferredDate },
        });
      }
      if (
        method === "GET" &&
        url.origin === "http://localhost:3000" &&
        !path.startsWith("/api/")
      )
        return route.continue();
      return route.abort();
    });
  }
}

export const test = base.extend<{ calendar: Calendar }>({
  calendar: [
    async ({ page }, use) => {
      const calendar = new Calendar();
      await calendar.attach(page);
      await page.clock.setFixedTime(new Date("2030-01-03T10:00:00Z"));
      await page.setExtraHTTPHeaders({ "x-booking-client-only": "1" });
      await page.goto("/rezerwacja");
      await expect(page.getByRole("button", { name: "08:00" })).toBeVisible({
        timeout: 30000,
      });
      await use(calendar);
    },
    { auto: true },
  ],
});

export async function fillForm(page: Page) {
  await page.getByRole("button", { name: "Serwis olejowy" }).click();
  await page.getByPlaceholder(/Opisz krótko/).fill("Serwis testowy");
  await page.getByPlaceholder("np. Audi").fill("Auto");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Model");
  await page.getByPlaceholder("Jan Kowalski").fill("Osoba Testowa");
  await page.getByPlaceholder("500 600 700").fill("000000000");
}
