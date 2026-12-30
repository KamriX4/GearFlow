import { randomInt, randomUUID, scryptSync } from "node:crypto";
import type { ClientVehicle } from "../../workshop-frontend/app/composables/useClientApi";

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
};

type Booking = {
  trackingToken: string;
  ownerId?: number;
  vehicle: ClientVehicle;
  preferredDate: string;
  status: "Pending" | "Confirmed" | "Rejected";
  rejectionReason: string | null;
};

type VehicleInput = Partial<Omit<ClientVehicle, "id">>;

// Jedna instancja na test. Karty w tym samym kontekście dzielą dane.
export class Session {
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
      !entry ||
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
    this.current = entry.profile;
    return true;
  }

  logout() {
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
    const bookings = [...this.bookings.values()]
      .filter((booking) => booking.ownerId === ownerId)
      .reverse()
      .map(({ trackingToken, vehicle, preferredDate, status }) => ({
        trackingToken,
        preferredDate,
        status,
        brand: vehicle.brand,
        model: vehicle.model,
      }));
    return { bookings, orders: [] };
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
      trackingToken,
      ownerId: this.current?.id,
      vehicle,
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
    const { preferredDate, status, rejectionReason } = booking;
    return { preferredDate, status, rejectionReason };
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
    if (status !== "Confirmed" && status !== "Rejected")
      return "Wybierz decyzję warsztatu.";
    if (status === "Rejected" && (!reason.trim() || reason.length > 500))
      return "Podaj powód odrzucenia (do 500 znaków).";
    booking.status = status;
    booking.rejectionReason = status === "Rejected" ? reason.trim() : null;
  }
}
