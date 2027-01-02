import { randomInt, randomUUID, scryptSync } from "node:crypto";
import type { ClientVehicle } from "../../workshop-frontend/app/composables/useClientApi";
import type { OrderDetails } from "../../workshop-frontend/app/utils/orders";
import type { Route } from "@playwright/test";
import { demo, SimulatedOrders } from "./orders";

type Registration = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  website?: string;
};

type Account = Omit<
  Registration,
  "password" | "confirmPassword" | "website"
> & {
  id: number;
  vehicles: ClientVehicle[];
  avatar?: string | null;
};

type Booking = {
  id: number;
  trackingToken: string;
  createdAt: string;
  ownerId?: number;
  vehicle: ClientVehicle;
  preferredDate: string;
  status: "Pending" | "Confirmed" | "Rejected";
  repair?: OrderDetails;
  rejectionReason: string | null;
  faultDescription: string;
  categoryIds: number[];
  contactPhone: string;
  guestName: string | null;
  guestEmail: string | null;
};

type VehicleInput = Partial<Omit<ClientVehicle, "id">>;

// Jedna instancja na test. Karty w tym samym kontekście dzielą dane.
export class Session {
  private orders = new SimulatedOrders();
  private advisor = false;
  private advisorProfile?: Account;
  private accountChanges = new Map<number, {
    verificationId: string; code: string; sent: number; attempts: number;
    email?: string; verifier: Buffer; verifyNew: boolean;
  }>();

  handleOrders(route: Route) {
    return this.orders.handle(route, this.current?.id, this.advisor);
  }

  enableAdvisor() {
    if (this.advisorProfile) return;
    this.advisorProfile = {
      id: -1, firstName: "Adam", lastName: "Serwis", phone: "500600701", email: demo.advisor, vehicles: [],
    };
    this.accounts.set(demo.advisor, { profile: this.advisorProfile, verifier: scryptSync(demo.password, demo.advisor, 32) });
  }

  seedDemo() {
    this.enableAdvisor();
    const data = {
      firstName: "Anna", lastName: "Nowak", phone: "500600700", email: demo.client,
      password: demo.password, confirmPassword: demo.password,
    };
    const verification = this.register(data);
    if (typeof verification === "string" ||
        !this.confirm(data.email, verification.verificationId, verification.code) || !this.login(data))
      throw new Error("Nie udało się utworzyć konta demonstracyjnego.");
    const visit = this.book({
      vehicleId: null, brand: "Audi", model: "A6", licensePlate: "GKA 12345", fuelType: "Diesel",
      preferredDate: "2030-01-03T08:00:00", guestName: null, guestEmail: null, categoryIds: [7],
      faultDescription: "Podczas hamowania słychać pisk z przodu.", contactPhone: data.phone,
    })!;
    const token = visit.trackingToken;
    this.decide(token, "Confirmed");
    this.repair(token, "Received", "2030-01-03T07:10:00Z");
    this.repair(token, "Diagnostics", "2030-01-03T07:20:00Z");
    const order = this.bookings.get(token)!.repair!;
    order.mechanicDiagnosis = "Zużyte przednie klocki hamulcowe. Tarcze w dobrym stanie.";
    this.orders.message(order, "Dzień dobry, wystarczy wymiana przednich klocków. Czy możemy rozpocząć pracę?", true);
    this.orders.publish(order, [
      { type: "Part", name: "Klocki hamulcowe przednie, komplet", quantity: 1, unitPriceNet: 200, vatRate: 23 },
      { type: "Labor", name: "Wymiana klocków i kontrola hamulców", quantity: 1, unitPriceNet: 150, vatRate: 23 },
    ], "Wycena obejmuje części i robociznę.");
    this.logout();
  }
  private accounts = new Map<string, { profile: Account; verifier: Buffer }>();
  private nextVehicleId = 1;
  private bookings = new Map<string, Booking>();
  private current?: Account;
  private nextAccountId = 1;
  private pending = new Map<
    string,
    {
      profile: Account;
      verifier: Buffer;
      verificationId: string;
      code: string;
      sent: number;
      attempts: number;
    }
  >();

  register(data: Registration) {
    const email = data.email.trim().toLowerCase();
    if (data.website) return "Nie udało się rozpocząć rejestracji.";
    if (data.password !== data.confirmPassword)
      return "Hasła muszą być identyczne.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return "Podaj poprawny adres e-mail.";
    if (this.accounts.has(email))
      return "Użytkownik o podanym adresie e-mail już istnieje.";
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(data.password))
      return "Hasło musi mieć co najmniej 8 znaków, małą i wielką literę oraz cyfrę.";
    if (!/^(\+48\s?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$/.test(data.phone))
      return "Podaj poprawny 9-cyfrowy numer telefonu.";
    if (data.firstName.trim().length < 2 || data.lastName.trim().length < 2)
      return "Podaj imię i nazwisko.";
    const sent = Date.now();
    const previous = this.pending.get(email);
    if (previous && sent - previous.sent < 60_000)
      return "Odczekaj minutę przed wysłaniem kolejnego kodu.";
    const profile = {
      id: this.nextAccountId++,
      email,
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      phone: data.phone,
      vehicles: [],
    };
    const verificationId = randomUUID();
    const code = randomInt(1_000_000).toString().padStart(6, "0");
    this.pending.set(email, {
      verificationId,
      code,
      sent,
      attempts: 5,
      profile,
      verifier: scryptSync(data.password, email, 32),
    });
    return { verificationId, code };
  }

  confirm(email: string, verificationId: string, code: string) {
    const key = email.trim().toLowerCase();
    const entry = this.pending.get(key);
    if (
      !entry || this.accounts.has(key) ||
      entry.verificationId !== verificationId ||
      entry.attempts <= 0 ||
      Date.now() - entry.sent >= 600_000
    )
      return false;
    entry.attempts--;
    if (code !== entry.code) return false;
    this.pending.delete(key);
    this.accounts.set(key, {
      profile: entry.profile,
      verifier: entry.verifier,
    });
    return true;
  }

  login({ email, password }: Pick<Registration, "email" | "password">) {
    const entry = this.accounts.get(email.trim().toLowerCase());
    if (
      !entry ||
      !entry.verifier.equals(scryptSync(password, entry.profile.email, 32))
    )
      return false;
    this.advisor = entry.profile === this.advisorProfile;
    this.current = this.advisor ? undefined : entry.profile;
    return true;
  }

  async account(route: Route, notify: (code: string, email: string) => void) {
    const user = this.advisor ? this.advisorProfile : this.current;
    const fail = (status: number, message = "Brak dostępu.") => route.fulfill({ status, json: { message } });
    if (!user) return fail(401);
    const entry = this.accounts.get(user.email)!;
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (method === "GET" && path === "/api/Account") {
      const { firstName, lastName, phone, email, avatar = null } = user;
      return route.fulfill({ json: { firstName, lastName, phone, email, avatar } });
    }
    const data = request.postDataJSON();
    if (method === "PUT" && path === "/api/Account") {
      const { firstName, lastName, phone, avatar } = data;
      if (![firstName, lastName].every(v => v?.trim().length >= 2 && v.length <= 60 && /\p{L}/u.test(v)) ||
        !/^(\+48\s?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$/.test(phone) ||
        (avatar != null && Buffer.from(avatar, "base64").length !== 65536))
        return fail(400, "Sprawdź dane profilu.");
      Object.assign(user, { firstName: firstName.trim(), lastName: lastName.trim(), phone, avatar });
      return route.fulfill({ status: 204 });
    }
    const pending = this.accountChanges.get(user.id);
    const send = (address: string, verifier: Buffer, email?: string, verifyNew = false) => {
      const verificationId = randomUUID();
      const code = randomInt(1_000_000).toString().padStart(6, "0");
      this.accountChanges.set(user.id, { verificationId, code, sent: Date.now(), attempts: 5, email, verifier, verifyNew });
      notify(code, address);
      return route.fulfill({ status: 202, json: { verificationId, address } });
    };
    if (method === "POST" && path === "/api/Account/change") {
      if (!data.currentPassword || !entry.verifier.equals(scryptSync(data.currentPassword, user.email, 32)))
        return fail(400, "Obecne hasło jest nieprawidłowe.");
      if (pending && Date.now() - pending.sent < 60_000)
        return fail(429, "Odczekaj minutę przed wysłaniem kolejnego kodu.");
      if ((data.newEmail == null) === (data.newPassword == null)) return fail(400);
      const email = data.newEmail?.trim().toLowerCase();
      if (email != null) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100)
          return fail(400, "Podaj poprawny adres e-mail.");
        if (this.accounts.has(email)) return fail(409, "Ten adres e-mail jest już zajęty.");
        return send(user.email, scryptSync(data.currentPassword, email, 32), email);
      }
      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(data.newPassword) ||
        data.newPassword === data.currentPassword || Buffer.byteLength(data.newPassword) > 72)
        return fail(400, "Wybierz inne hasło zgodne z wymaganiami.");
      return send(user.email, scryptSync(data.newPassword, user.email, 32));
    }
    if (method === "POST" && path === "/api/Account/confirm") {
      if (!pending || pending.verificationId !== data.verificationId || Date.now() - pending.sent >= 600_000 ||
        pending.attempts-- <= 0 || data.code !== pending.code)
        return fail(400, "Kod jest błędny, wygasł lub przekroczono limit prób.");
      this.accountChanges.delete(user.id);
      if (pending.email) {
        if (this.accounts.has(pending.email)) return fail(409, "Ten adres e-mail jest już zajęty.");
        if (!pending.verifyNew) return send(pending.email, pending.verifier, pending.email, true);
        this.accounts.delete(user.email);
        user.email = pending.email;
        this.accounts.set(user.email, entry);
      }
      entry.verifier = pending.verifier;
      this.logout();
      return route.fulfill({ status: 204 });
    }
    return fail(404);
  }

  advisorVisit(route: Route, services: { id: number; name: string }[], now: string) {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const fail = (status: number, message = "Brak dostępu.") => route.fulfill({ status, json: { message } });
    if (!this.advisor) return fail(this.current ? 403 : 401);
    const visits = [...this.bookings.values()];
    if (request.method() === "GET" && path === "/api/Bookings/queue") {
      return route.fulfill({ json: visits.filter(b => (b.status === "Pending" || b.status === "Confirmed") && !b.repair)
        .sort((a, b) => a.preferredDate.localeCompare(b.preferredDate))
        .map(b => {
          const owner = [...this.accounts.values()].find(a => a.profile.id === b.ownerId)?.profile;
          return {
            id: b.id, status: b.status, preferredDate: b.preferredDate, contactPhone: b.contactPhone,
            faultDescription: b.faultDescription, brand: b.vehicle.brand, model: b.vehicle.model,
            licensePlate: b.vehicle.licensePlate, name: owner ? owner.firstName + " " + owner.lastName : b.guestName,
            services: services.filter(s => b.categoryIds.includes(s.id)).map(s => s.name),
          };
        }) });
    }
    const visit = visits.find(b => b.id === Number(path.match(/\d+/)?.[0]));
    if (!visit) return fail(404);
    const data = request.postDataJSON();
    if (visit.repair) return fail(409, "Pojazd jest już przyjęty.");
    if (request.method() === "PATCH" && path.endsWith("/status")) {
      if (data.expectedStatus && data.expectedStatus !== visit.status) return fail(409, "Status rezerwacji się zmienił.");
      const problem = this.decide(visit.trackingToken, data.status, data.rejectionReason ?? "");
      return problem ? fail(400, problem) : route.fulfill({ json: { id: visit.id, status: visit.status } });
    }
    if (request.method() === "POST" && path.startsWith("/api/WorkOrders/from-booking/")) {
      if (!Number.isInteger(data.intakeMileage) || data.intakeMileage < 0 || data.intakeMileage > 2147483647) return fail(400);
      const problem = this.repair(visit.trackingToken, "Received", now);
      if (problem) return fail(409, problem);
      const order = this.bookings.get(visit.trackingToken)!.repair!;
      order.intakeMileage = data.intakeMileage;
      return route.fulfill({ status: 201, json: order });
    }
    return fail(404);
  }

  logout() {
    this.advisor = false;
    this.current = undefined;
  }

  profile() {
    if (!this.current) return;
    const { firstName, lastName, phone, email, vehicles } = this.current;
    return { firstName, lastName, phone, email, vehicles };
  }

  history() {
    if (!this.current) return;
    const ownerId = this.current.id;
    const visits = [...this.bookings.values()]
      .filter((booking) => booking.ownerId === ownerId)
      .reverse();
    const bookings = visits.map(({ trackingToken, vehicle, preferredDate, status, createdAt }) => ({
      trackingToken,
      createdAt,
      preferredDate,
      status,
      brand: vehicle.brand,
      model: vehicle.model,
    }));
    const orders = visits.flatMap(({ repair, vehicle, trackingToken }) => repair ? [{
      trackingToken,
      id: repair.id,
      orderNumber: repair.orderNumber,
      estimateStatus: repair.estimates[0]?.status ?? "Draft",
      status: repair.status,
      createdAt: repair.receivedAt,
      brand: vehicle.brand,
      model: vehicle.model,
    }] : []);
    return { bookings, orders };
  }

  private vehicle(data: VehicleInput): ClientVehicle | undefined {
    if (!data.brand?.trim() || !data.model?.trim()) return;
    const car = {
      id: this.nextVehicleId++,
      brand: data.brand.trim(),
      model: data.model.trim(),
      year: data.year ? Number(data.year) : null,
      licensePlate: data.licensePlate?.trim().toUpperCase() || "BRAK",
      fuelType: data.fuelType || null,
      transmissionType: data.transmissionType || null,
      vin: data.vin?.trim().toUpperCase() || null,
    };
    this.current?.vehicles.push(car);
    return car;
  }

  addVehicle(data: VehicleInput) {
    if (!this.current) return;
    return this.vehicle(data);
  }

  book(
    data: VehicleInput & {
      vehicleId: number | null;
      preferredDate: string;
      guestName: string | null;
      guestEmail: string | null;
      faultDescription: string;
      contactPhone: string;
      categoryIds: number[];
    },
  ) {
    if (!this.current && !data.guestName?.trim()) return;
    const vehicle =
      data.vehicleId == null
        ? this.vehicle(data)
        : this.current?.vehicles.find((car) => car.id === data.vehicleId);
    if (!vehicle) return;
    const trackingToken = randomUUID();
    this.bookings.set(trackingToken, {
      id: this.bookings.size + 1,
      trackingToken,
      createdAt: new Date().toISOString(),
      ownerId: this.current?.id,
      vehicle,
      guestName: data.guestName,
      guestEmail: data.guestEmail,
      contactPhone: data.contactPhone,
      categoryIds: data.categoryIds,
      faultDescription: data.faultDescription,
      preferredDate: data.preferredDate,
      status: "Pending",
      rejectionReason: null,
    });
    return {
      trackingToken,
      preferredDate: data.preferredDate,
      status: "Pending",
    };
  }

  status(token: string) {
    const booking = this.bookings.get(token);
    if (!booking) return;
    const { preferredDate, status, rejectionReason, repair } = booking;
    return { preferredDate, status, rejectionReason,
      repair: repair && { status: repair.status, receivedAt: repair.receivedAt } };
  }

  repair(token: string, stage: string, now: string) {
    const booking = this.bookings.get(token);
    if (booking?.status !== "Confirmed") return "Najpierw potwierdź wizytę.";
    if (!booking.repair && stage !== "Received") return "Najpierw przyjmij pojazd.";
    if (!booking.repair) {
      booking.repair = this.orders.receive(booking.ownerId, booking.vehicle, booking.faultDescription, now, token);
    } else if (stage !== booking.repair.status) {
      if (booking.repair.estimates[0]?.status === "Pending" || ["EstimateAccepted", "EstimateDeclined"].includes(stage))
        return "Ten etap zależy od decyzji dotyczącej kosztorysu.";
      booking.repair.status = stage;
      this.orders.notify(booking.ownerId, "Status", stage, booking.repair);
    }
  }

  bookingData(token: string, phone: string | null, sameBrowser: boolean, forRetry: boolean) {
    const b = this.bookings.get(token);
    if (!b || (forRetry && b.status !== "Rejected")) return 404;
    if (b.ownerId && b.ownerId !== this.current?.id) return 401;
    if (!b.ownerId && !sameBrowser) {
      const digits = phone?.replace(/\D/g, "");
      if (!digits || digits.length < 9 || digits !== b.contactPhone.replace(/\D/g, ""))
        return 403;
    }
    const { id, ...vehicle } = b.vehicle;
    const owner = b.ownerId ? this.current : undefined;
    return {
      vehicleId: b.ownerId ? id : null,
      orderId: b.ownerId ? b.repair?.id : null,
      orderNumber: b.repair?.orderNumber,
      vehicle,
      categoryIds: b.categoryIds,
      faultDescription: b.faultDescription,
      contactPhone: b.contactPhone,
      guestName: owner && !forRetry ? [owner.firstName, owner.lastName].join(" ") : b.guestName,
      guestEmail: owner && !forRetry ? owner.email : b.guestEmail,
    };
  }

  occupied(date: string) {
    return [...this.bookings.values()]
      .filter(
        (b) => b.status !== "Rejected" && b.preferredDate.slice(0, 10) === date,
      )
      .map((b) => b.preferredDate.slice(11, 16));
  }

  decide(token: string, status: string, reason = "") {
    const booking = this.bookings.get(token);
    if (!booking) return "Nie znaleziono rezerwacji w tej sesji.";
    if (booking.repair) return "Pojazd jest już przyjęty.";
    if (status !== "Confirmed" && status !== "Rejected")
      return "Wybierz decyzję warsztatu.";
    if (status === "Rejected" && (!reason.trim() || reason.length > 500))
      return "Podaj powód odrzucenia (do 500 znaków).";
    if (booking.status !== status) this.orders.notify(booking.ownerId, "Booking", status, undefined, token);
    booking.status = status;
    booking.rejectionReason = status === "Rejected" ? reason.trim() : null;
  }
}
