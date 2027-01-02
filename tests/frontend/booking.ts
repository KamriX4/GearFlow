import { test as base, expect, type Page } from "@playwright/test";
import { Session } from "./session";
import { simulationControls } from "./simulationControls";
import { repairStates } from "../../workshop-frontend/app/utils/bookingStatus";

export { expect };
export const friday = "2030-01-04";
export const monday = "2030-01-07";
const simulationTime = "2030-01-03T10:00:00Z";
export const full = ["08:00", "08:00", "11:00", "11:00", "14:30"];

// Kolejność i nazwy domyślnych kategorii z DbInitializer.SeedServiceCategoriesAsync.
const serviceCategories = [
  ["serwis-olejowy", "Serwis olejowy"],
  ["silnik-i-osprzet", "Silnik i osprzęt"],
  ["klimatyzacja", "Klimatyzacja"],
  ["rozrzad-i-naped", "Rozrząd i napęd"],
  ["diagnostyka", "Diagnostyka"],
  ["elektronika", "Elektronika"],
  ["uklad-hamulcowy", "Układ hamulcowy"],
  ["zawieszenie-i-uklad-kierowniczy", "Zawieszenie i układ kierowniczy"],
  ["inne", "Inne / Nietypowa usterka"],
].map(([slug, name], index) => ({
  id: index + 1,
  slug,
  name,
  description: null,
  isActive: true,
}));

class Calendar {
  mailCode = "";
  onMail = (_code: string, _address?: string) => {};
  enableAdvisor() {
    this.session.enableAdvisor();
  }
  days = new Map<string, string[]>();
  offline = false;
  posts: string[] = [];
  private session = new Session();
  seedDemo() {
    this.session.seedDemo();
  }
  get vehicles() {
    return this.session.profile()?.vehicles ?? [];
  }
  beforeRead = async (_date: string) => {};
  beforeStatus = async () => {};
  beforeDetails = async () => {};

  availability(date: string) {
    const slots = [
      ...(this.days.get(date) ?? []),
      ...this.session.occupied(date),
    ];
    return {
      isDayFull: slots.length >= 5,
      remainingDaily: Math.max(0, 5 - slots.length),
      fullSlots: [...new Set(slots)].filter(
        (time) =>
          slots.filter((s) => s === time).length >= (time === "14:30" ? 1 : 2),
      ),
    };
  }

  private full(preferredDate: string) {
    const current = this.availability(preferredDate.slice(0, 10));
    return (
      current.isDayFull ||
      current.fullSlots.includes(preferredDate.slice(11, 16))
    );
  }

  async attach(page: Page, controls: boolean) {
    const retryCookie = (token: string) =>
      "gearflow-retry-" + token.replaceAll("-", "").slice(0, 12);
    if (controls) await page.context().addInitScript(simulationControls, repairStates);
    await page.context().route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      const method = request.method();
      const fail = (status: number, message: string) =>
        route.fulfill({ status, json: { message } });
      if (path === "/api/Account" || path.startsWith("/api/Account/")) {
        if (request.headers()["x-gearflow"] !== "web") return fail(401, "Zaloguj się.");
        return this.session.account(route, (code, address) => {
          this.mailCode = code;
          this.onMail(code, address);
        });
      }
      if (path === "/api/Bookings/queue" || /^\/api\/Bookings\/\d+\/status$/.test(path)
        || path.startsWith("/api/WorkOrders/from-booking/")) {
        if (request.headers()["x-gearflow"] !== "web") return fail(401, "Zaloguj się.");
        return this.session.advisorVisit(route, serviceCategories, simulationTime);
      }
      if (path === "/api/Orders" || path.startsWith("/api/Orders/")) {
        if (request.headers()["x-gearflow"] !== "web") return route.fulfill({ status: 401 });
        return this.session.handleOrders(route);
      }
      if (method === "POST" && path === "/api/Auth/register") {
        const result = this.session.register(request.postDataJSON());
        if (typeof result === "string")
          return fail(result.startsWith("Odczekaj") ? 429 : 400, result);
        this.mailCode = result.code;
        this.onMail(result.code);
        return route.fulfill({
          status: 202,
          json: { verificationId: result.verificationId },
        });
      }
      if (method === "POST" && path === "/api/Auth/register/confirm") {
        const { email, verificationId, code } = request.postDataJSON();
        if (!this.session.confirm(email, verificationId, code))
          return fail(
            400,
            "Kod jest błędny, wygasł lub przekroczono limit prób.",
          );
        return route.fulfill({ json: { role: "Client" } });
      }
      if (method === "POST" && path === "/api/Auth/login") {
        if (!this.session.login(request.postDataJSON()))
          return fail(401, "Nieprawidłowy e-mail lub hasło.");
        return route.fulfill({ status: 204 });
      }
      if (method === "POST" && path === "/api/Auth/logout") {
        this.session.logout();
        return route.fulfill({ status: 204 });
      }
      if (
        method === "GET" &&
        (path === "/api/Client" || path === "/api/Client/history")
      ) {
        const json =
          path === "/api/Client"
            ? this.session.profile()
            : this.session.history();
        if (!json || request.headers()["x-gearflow"] !== "web")
          return route.fulfill({ status: 401 });
        return route.fulfill({ json });
      }
      if (path === "/api/Bookings/status" && method === "POST") {
        await this.beforeStatus();
        const json = this.session.status(request.postDataJSON().token);
        return json ? route.fulfill({ json }) : route.fulfill({ status: 404 });
      }
      if (method === "POST" && ["/api/Bookings/retry", "/api/Bookings/details"].includes(path)) {
        if (path === "/api/Bookings/details") await this.beforeDetails();
        const { token, phone } = request.postDataJSON();
        const cookies = await page.context().cookies(request.url());
        const sameBrowser = cookies.some((c) => c.name === retryCookie(token));
        const forRetry = path.endsWith("/retry");
        const result = this.session.bookingData(token, phone, sameBrowser, forRetry);
        if (typeof result === "number") return route.fulfill({ status: result });
        if (forRetry) return route.fulfill({ json: result });
        const { vehicle, categoryIds, guestName, guestEmail, contactPhone, faultDescription } = result;
        const services = serviceCategories.filter(c => categoryIds.includes(c.id)).map(c => c.name);
        return route.fulfill({ json: {
          vehicle, services, name: guestName, email: guestEmail, contactPhone, faultDescription,
          orderId: result.orderId, orderNumber: result.orderNumber,
        } });
      }
      const vehiclePath = path.match(/^\/api\/Client\/vehicles\/(\d+)$/);
      if (vehiclePath && (method === "GET" || method === "PATCH")) {
        const account = this.session.profile();
        if (!account || request.headers()["x-gearflow"] !== "web")
          return route.fulfill({ status: 401 });
        const car = account.vehicles.find(v => v.id === Number(vehiclePath[1]));
        if (!car) return route.fulfill({ status: 404 });
        if (method === "PATCH") {
          const data = request.postDataJSON();
          const plate = data.licensePlate?.trim().toUpperCase();
          const vin = data.vin?.trim().toUpperCase();
          const fuel = data.fuelType?.trim();
          const transmission = data.transmissionType?.trim();
          if (!data.brand?.trim() || !data.model?.trim() ||
              (data.year != null && (data.year < 1950 || data.year > new Date().getFullYear() + 1)) ||
              (vin && vin.length !== 17) || plate?.length > 15 || fuel?.length > 20 || transmission?.length > 20 ||
              !(data.year || vin || fuel || transmission || (plate && plate !== "BRAK")))
            return fail(400, "Sprawdź dane pojazdu.");
          if (data.brand.trim() !== car.brand || data.model.trim() !== car.model ||
              (data.year && car.year != null) || (vin && car.vin?.trim()) ||
              (plate && plate !== "BRAK" && car.licensePlate !== "BRAK" && car.licensePlate.trim()) ||
              (fuel && car.fuelType?.trim()) || (transmission && car.transmissionType?.trim()))
            return fail(409, "Dane pojazdu się zmieniły. Sprawdź aktualne wartości.");
          if (data.year) car.year = data.year;
          if (vin) car.vin = vin;
          if (plate && plate !== "BRAK") car.licensePlate = plate;
          if (fuel) car.fuelType = fuel;
          if (transmission) car.transmissionType = transmission;
        }
        return route.fulfill({ json: car });
      }
      if (method === "POST" && path === "/api/Client/vehicles") {
        if (
          !this.session.profile() ||
          request.headers()["x-gearflow"] !== "web"
        )
          return route.fulfill({ status: 401 });
        const data = request.postDataJSON();
        if (data.vin && data.vin.trim().length !== 17)
          return fail(400, "Numer VIN musi mieć 17 znaków.");
        const json = this.session.addVehicle(data);
        return json
          ? route.fulfill({ json })
          : fail(400, "Podaj markę i model pojazdu.");
      }
      if (
        controls &&
        method === "POST" &&
        url.origin === "http://localhost:3000" &&
        path === "/api/simulation/decision"
      ) {
        const { token, status, reason, stage, now } = request.postDataJSON();
        const previous = this.session.status(token);
        if (status === "Read")
          return previous ? route.fulfill({ json: previous }) : fail(404, "Brak rezerwacji.");
        if (status === "Repair") {
          if (!Object.hasOwn(repairStates, stage)) return fail(400, "Nieznany etap naprawy.");
          const error = this.session.repair(token, stage, now);
          return error ? fail(400, error) : route.fulfill({ status: 204 });
        }
        if (
          previous?.status === "Rejected" &&
          status === "Confirmed" &&
          this.full(previous.preferredDate)
        )
          return fail(409, "Termin jest już zajęty.");
        const error = this.session.decide(token, status, reason);
        return error ? fail(400, error) : route.fulfill({ status: 204 });
      }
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
        return route.fulfill({ json: serviceCategories });
      if (method === "GET" && path === "/api/Bookings/availability") {
        const date = url.searchParams.get("date")!;
        await this.beforeRead(date);
        if (this.offline) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({ json: this.availability(date) });
      }
      if (method === "POST" && path === "/api/Bookings") {
        const data = request.postDataJSON();
        this.posts.push(data.preferredDate);
        if (this.full(data.preferredDate))
          return fail(409, "Termin już zajęty");
        const json = this.session.book(data);
        if (!json) return fail(400, "Sprawdź dane i właściciela pojazdu.");
        if (!this.session.profile()) {
          await page.context().addCookies([{
            name: retryCookie(json.trackingToken),
            value: "simulated",
            domain: url.hostname,
            path: "/api/Bookings",
            httpOnly: true,
            sameSite: "Strict",
          }]);
        }
        return route.fulfill({ json });
      }
      if (
        method === "GET" &&
        url.origin === "http://localhost:3000" &&
        (!path.startsWith("/api/") || path.startsWith("/api/_nuxt_icon/"))
      )
        return route.continue();
      return route.abort();
    });
  }
}

export const test = base.extend<{ calendar: Calendar; controls: boolean; autoOpenBooking: boolean }>({
  controls: [false, { option: true }],
  autoOpenBooking: [true, { option: true }],
  calendar: [
    async ({ page, controls, autoOpenBooking }, use) => {
      const calendar = new Calendar();
      await calendar.attach(page, controls);
      await page.clock.setFixedTime(new Date(simulationTime));
      await page.setExtraHTTPHeaders({ "x-booking-client-only": "1" });
      if (autoOpenBooking) {
        await page.goto("/rezerwacja");
        await expect(page.getByRole("button", { name: "08:00" })).toBeVisible({
          timeout: 30000,
        });
      }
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
