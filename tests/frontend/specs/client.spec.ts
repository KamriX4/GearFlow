import type { Page } from "@playwright/test";
import { test, expect, fillForm, friday } from "../booking";
import { demo } from "../orders";

test.use({ controls: true });

async function fillRegistration(page: Page, email: string) {
  await page.goto("/konto");
  await page.getByRole("link", { name: "Załóż konto" }).click();
  await enterRegistrationData(page, email);
}

async function enterRegistrationData(page: Page, email: string) {
  await page.getByLabel("Imię").fill("Ewa");
  await page.getByLabel("Nazwisko").fill("Kowalska");
  await page.getByLabel("Telefon").fill("500600700");
  await page.getByLabel("Adres e-mail").fill(email);
  await page.getByLabel("Hasło", { exact: true }).fill("Testowe123");
  await page.getByLabel("Powtórz hasło").fill("Testowe123");
}

async function register(
  page: Page,
  calendar: { mailCode: string },
  email: string,
) {
  await fillRegistration(page, email);
  await page.getByRole("button", { name: "Zarejestruj się" }).click();
  const code = page.getByLabel("Kod z wiadomości e-mail");
  await expect(code).toBeVisible();
  await code.fill(calendar.mailCode);
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(
    page.getByText("Tu pojawią się Twoje rezerwacje i naprawy."),
  ).toBeVisible();
}

test.describe("Start nagrywarki", () => {
  test.use({ autoOpenBooking: false });

  test("Można przejść do rejestracji przed pobraniem godzin", async ({ page, calendar }) => {
    const gate = Promise.withResolvers<void>();
    calendar.beforeRead = () => gate.promise;
    let delivered = "";
    calendar.onMail = code => { delivered = code; };
    try {
      await page.goto("/rezerwacja", { waitUntil: "commit" });
      await page.getByRole("link", { name: "Strefa Klienta", exact: true }).click();
      await page.getByRole("link", { name: "Załóż konto" }).click();
      await enterRegistrationData(page, "test@example.org");
      await page.getByRole("button", { name: "Zarejestruj się" }).click();
      await expect(page.getByLabel("Kod z wiadomości e-mail")).toBeVisible();
      expect(delivered).toMatch(/^[0-9]{6}$/);
    } finally {
      gate.resolve();
    }
  });
});

test("Ikony znikają podczas wpisywania, a tekst przycisków jest wyśrodkowany", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/logowanie");
  for (const action of ["Zaloguj się", "Zarejestruj się"]) {
    const button = page.getByRole("button", { name: action });
    await expect(button).toBeEnabled();
    await expect(button).toHaveCSS("color", "rgb(255, 255, 255)");
    const offset = await button.evaluate(element => {
      const range = document.createRange();
      const text = [...element.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      range.selectNodeContents(text!);
      const label = range.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return (label.left + label.right - box.left - box.right) / 2;
    });
    expect(Math.abs(offset)).toBeLessThan(1);
    for (const input of await page.locator('input[type="email"],input[type="password"]').all()) {
      const icon = input.locator('..').locator('[data-slot="leading"]');
      await expect(icon).toBeVisible();
      await input.focus();
      await expect(icon).toBeHidden();
      await input.fill("test");
      await input.blur();
      await expect(icon).toBeHidden();
      await input.clear();
      await input.blur();
      await expect(icon).toBeVisible();
    }
    if (action === "Zaloguj się") await page.getByRole("link", { name: "Załóż konto" }).click();
  }
});

test("Walidacja logowania i rejestracji wskazuje pola po próbie wysłania", async ({ page, calendar }) => {
  await page.goto("/logowanie");
  const invalid = page.locator('form input[aria-invalid="true"]');
  await expect(page.getByLabel("Adres e-mail")).toBeVisible();
  await expect(invalid).toHaveCount(0);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(invalid).toHaveCount(2);
  await expect(page.getByLabel("Adres e-mail")).toBeFocused();
  await expect(page.getByText("Podaj hasło.")).toBeVisible();
  await page.getByLabel("Adres e-mail").fill("test@");
  await expect(page.getByText("Podaj poprawny adres e-mail.")).toBeVisible();
  await page.getByLabel("Adres e-mail").fill("test@example.org");
  await expect(invalid).toHaveCount(1);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByLabel("Hasło")).toBeFocused();
  await page.getByRole("link", { name: "Załóż konto" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const send = page.getByRole("button", { name: "Zarejestruj się" });
  await expect(send).toBeVisible();
  await expect(invalid).toHaveCount(0);
  await send.click();
  await expect(invalid).toHaveCount(6);
  await expect(page.getByLabel("Imię")).toBeFocused();
  await page.getByLabel("Imię").fill("Ewa");
  await page.getByLabel("Telefon").fill("123");
  await page.getByLabel("Hasło", { exact: true }).fill("test");
  await send.click();
  await expect(page.getByLabel("Nazwisko")).toBeFocused();
  await expect(page.getByText("Podaj 9-cyfrowy numer telefonu.")).toBeVisible();
  await expect(page.getByText(/Hasło musi mieć/)).toBeVisible();
  expect(calendar.mailCode).toBe("");
});

test("Rejestracja wymaga zgodnych haseł i kodu z poczty", async ({
  page,
  calendar,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillRegistration(page, "mail@example.org");
  await page.getByLabel("Powtórz hasło").fill("Niezgodne1");
  await page.getByRole("button", { name: "Zarejestruj się" }).click();
  await expect(page.getByText("Hasła muszą być identyczne.")).toBeVisible();
  expect(calendar.mailCode).toBe("");
  await page.getByLabel("Powtórz hasło").fill("Testowe123");
  await expect(page.getByText("Hasła muszą być identyczne.")).toBeHidden();
  await page.getByRole("button", { name: "Zarejestruj się" }).click();
  const code = page.getByLabel("Kod z wiadomości e-mail");
  await expect(code).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Wyślij ponownie/ }),
  ).toBeDisabled();
  expect(calendar.mailCode).toMatch(/^[0-9]{6}$/);
  await code.fill("123");
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(page.getByText(/Wpisz 6-cyfrowy kod/)).toBeVisible();
  await expect(code).toBeFocused();
  await code.fill(calendar.mailCode === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(page.getByText(/Kod jest błędny/)).toBeVisible();
  await code.fill(calendar.mailCode);
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(page.getByText("Moje pojazdy")).toBeVisible();
});

test("Logowanie i rejestracja pokazują krótki komunikat pod formularzem", async ({ page, calendar }) => {
  await page.goto("/logowanie");
  await expect(page.getByRole("button", { name: "Zaloguj się" })).toBeEnabled();
  await page.getByLabel("Adres e-mail").fill("konto@example.org");
  await page.getByLabel("Hasło").fill("Testowe123");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  const alert = page.locator("main form").getByRole("alert");
  await expect(alert).toContainText("Nieprawidłowy e-mail lub hasło");
  expect((await alert.boundingBox())!.height).toBeLessThanOrEqual(36);
  await register(page, calendar, "konto@example.org");
  const header = page.getByRole("link", { name: "Strefa Klienta", exact: true });
  const background = await header.evaluate(el => getComputedStyle(el).backgroundColor);
  for (const name of ["Wyloguj się", "Dodaj pojazd"]) {
    const button = page.getByRole("button", { name });
    await expect(button).toHaveCSS("cursor", "pointer");
    await expect(button).toHaveCSS("background-color", background);
  }
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await page.waitForURL("/");
  await fillRegistration(page, "konto@example.org");
  await page.getByRole("button", { name: "Zarejestruj się" }).click();
  await expect(alert).toContainText("Użytkownik o podanym adresie e-mail już istnieje.");
  expect((await alert.boundingBox())!.height).toBeLessThanOrEqual(36);
  await page.getByLabel("Adres e-mail").fill("inne@example.org");
  await expect(alert).toBeHidden();
});

async function book(page: Page, time: string) {
  await page.getByRole("button", { name: "Serwis olejowy" }).click();
  await page.getByPlaceholder(/Opisz krótko/).fill("Test pojazdu");
  await page.getByRole("button", { name: time }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  await expect(page).toHaveURL(/\/status#[a-f0-9-]{36}$/);
  return page.url();
}

async function checkPendingColors(page: Page) {
  const badge = page.getByText("Oczekuje na decyzję", { exact: true });
  await expect(badge).toHaveClass(/\btext-warning\b/);
  const color = await badge.evaluate(el => getComputedStyle(el).color);
  for (const text of [
    "Termin nie jest jeszcze potwierdzony.",
    "Przed przyjazdem poczekaj na potwierdzenie warsztatu.",
  ]) {
    const line = page.getByText(text, { exact: true });
    await expect(line).toHaveCSS("color", color);
    await expect(line).toHaveCSS("opacity", "1");
  }
}

async function rejectBooking(page: Page) {
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByLabel("Powód odrzucenia").fill("Termin niedostępny");
  await page.getByRole("button", { name: "Odrzuć" }).click();
  await expect(page.getByText("Rezerwacja odrzucona")).toBeVisible();
}

test("Inny termin dla gościa zachowuje dane bez poprzedniej skrytki i daty", async ({
  page, calendar,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillForm(page);
  await page.getByRole("button", { name: "Klimatyzacja" }).click();
  await page.getByPlaceholder("np. 2014").fill("2016");
  await page.getByPlaceholder("np. GKA 12345").fill("GKA 12345");
  await page.getByPlaceholder("jan@example.pl").fill("test@example.org");
  await page.getByRole("button", { name: /Zostawię auto/ }).click();
  const delivery = page.getByRole("region", { name: "Termin", exact: true });
  await expect(delivery).toContainText("04.01.2030 · Skrytka przy biurze");
  await expect(delivery).toContainText("07.01.2030, godz. 08:00 · Przyjęcie auta");
  const plan = await delivery.innerText();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await expect(delivery).toHaveText(plan, { useInnerText: true });
  await checkPendingColors(page);
  await rejectBooking(page);
  const status = page.url();
  const main = page.getByRole("main");
  await expect(delivery).toHaveText(plan, { useInnerText: true });
  await expect(main.getByText("Serwis testowy", { exact: true })).toBeVisible();
  await expect(main.getByRole("link", { name: "Strefa Klienta" })).toHaveCount(0);
  const retry = page.getByRole("link", { name: "Wybierz inny termin" });
  await retry.click();
  const date = page.getByLabel("Planowany dzień");
  await expect(date).toHaveValue("");
  await expect(date).toBeFocused();
  await expect(page.getByText("Wybrane obszary (2)")).toBeVisible();
  await expect(page.getByPlaceholder(/Opisz krótko/)).toHaveValue("Serwis testowy");
  await expect(page.getByPlaceholder("np. Audi")).toHaveValue("Auto");
  await expect(page.getByPlaceholder("np. 2014")).toHaveValue("2016");
  await expect(page.getByPlaceholder("np. GKA 12345")).toHaveValue("GKA 12345");
  await expect(page.getByPlaceholder("Jan Kowalski")).toHaveValue("Osoba Testowa");
  await expect(page.getByPlaceholder("jan@example.pl")).toHaveValue("test@example.org");
  await expect(page.getByPlaceholder("500 600 700")).toHaveValue("000000000");
  await expect(page.getByRole("button", { name: "08:00" })).toHaveCount(0);
  expect(calendar.posts).toHaveLength(1);
  await page.context().clearCookies();
  await page.reload();
  const phone = page.getByLabel("Telefon z rezerwacji");
  await phone.fill("111111111");
  await page.getByText("Wczytaj dane").click();
  await expect(page.getByText(/Numer nie zgadza/)).toBeVisible();
  await phone.fill("000 000 000");
  await page.getByText("Wczytaj dane").click();
  await expect(date).toHaveValue("");
  await date.fill(friday);
  await expect(page.getByRole("button", { name: /Zostawię auto/ })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "09:30" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  expect(page.url()).not.toBe(status);
  await expect(page.getByText("09:30", { exact: false })).toBeVisible();
  await expect(page.getByText("Serwis testowy", { exact: true })).toBeVisible();
  await expect(delivery).not.toContainText("Skrytka");
  await expect(delivery).toContainText("04.01.2030, godz. 09:30");
  expect(calendar.posts).toHaveLength(2);
  await page.goto(status);
  await expect(page.getByText("Rezerwacja odrzucona")).toBeVisible();
});

test("Potwierdzenie wizyty zachowuje obie daty skrytki", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await fillForm(page);
  await page.getByRole("button", { name: /Zostawię auto/ }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  const delivery = page.getByRole("region", { name: "Termin", exact: true });
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await expect(delivery).toContainText("04.01.2030 · Skrytka przy biurze");
  await checkPendingColors(page);
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByRole("button", { name: "Potwierdź wizytę" }).click();
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await expect(delivery).toContainText("07.01.2030, godz. 08:00 · Przyjęcie auta");
  await expect(delivery).toContainText("04.01.2030 · Skrytka przy biurze");
});

test("Inny termin dla klienta wykorzystuje pojazd z konta bez tworzenia kopii", async ({
  page, calendar,
}) => {
  await register(page, calendar, "klient@example.org");
  await page.goto("/rezerwacja");
  await page.getByPlaceholder("np. Audi").fill("Audi");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Q3");
  await page.getByPlaceholder("500 600 700").fill("700600500");
  await book(page, "11:00");
  await rejectBooking(page);
  await page.getByRole("link", { name: "Wybierz inny termin" }).click();
  await expect(page.getByLabel("Planowany dzień")).toHaveValue("");
  await expect(page.getByPlaceholder("np. Audi")).toBeDisabled();
  await expect(page.getByPlaceholder("500 600 700")).toHaveValue("700600500");
  await page.getByLabel("Planowany dzień").fill(friday);
  const slot = page.getByRole("button", { name: "11:00" });
  await expect(slot).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "08:00" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  await page.getByRole("link", { name: "Strefa Klienta", exact: true }).click();
  await expect(page.getByRole("button", { name: /Audi Q3.*Szczegóły pojazdu/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Oczekuje na decyzję.*Audi/ })).toBeVisible();
});

test("Status otwiera się automatycznie i zachowuje szczegóły po odświeżeniu", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await fillForm(page);
  await page.getByRole("button", { name: "Klimatyzacja" }).click();
  await page.getByPlaceholder("np. Audi").fill("Ford");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Kuga");
  await page.getByPlaceholder("np. 2014").fill("2018");
  await page.getByPlaceholder("np. GKA 12345").fill("GKA 12345");
  await page.getByPlaceholder(/17 znaków/).fill("ABCDEFGHIJKL12345");
  await page.getByText("Wybierz paliwo").click();
  await page.getByRole("option", { name: "Diesel" }).click();
  await page.getByText("Wybierz skrzynię").click();
  await page.getByRole("option", { name: "Manualna" }).click();
  await page.getByPlaceholder("jan@example.pl").fill("test@example.org");
  await page.getByRole("button", { name: "08:00" }).click();
  const term = page.getByRole("region", { name: "Termin", exact: true });
  await expect(term).toContainText("04.01.2030, godz. 08:00");
  await expect(term).not.toContainText("Skrytka");
  const regularTerm = await term.innerText();
  await page.getByText("Wyślij zgłoszenie").click();
  const summary = page.getByRole("region", { name: "Szczegóły zgłoszenia" });
  const pending = page.getByText("Termin nie jest jeszcze potwierdzony.");
  await expect(pending).toBeVisible();
  await expect(term).toHaveText(regularTerm, { useInnerText: true });
  for (const value of [
    "Ford Kuga", "2018", "GKA 12345", "ABCDEFGHIJKL12345", "Diesel", "Manualna",
    "Serwis olejowy", "Klimatyzacja", "Serwis testowy", "Osoba Testowa",
    "000000000", "test@example.org",
  ]) {
    await expect(summary.getByText(value, { exact: true })).toBeVisible();
  }
  const text = await summary.innerText();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kopiuj link" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await expect(page.getByText("Zgłoszenie wysłane")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Kopiuj link" })).toHaveCount(0);
  await expect(pending).toBeVisible();
  await expect(summary).toHaveText(text, { useInnerText: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().clearCookies();
  await page.reload();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  const phone = page.getByLabel("Telefon z rezerwacji");
  await expect(phone).toBeVisible();
  await expect(summary).toHaveCount(0);
  await phone.fill("111111111");
  await page.getByText("Pokaż szczegóły").click();
  await expect(page.getByText(/Numer nie zgadza/)).toBeVisible();
  await expect(page.getByText("test@example.org")).toHaveCount(0);
  await phone.fill("000000000");
  await page.getByText("Pokaż szczegóły").click();
  await expect(summary).toHaveText(text, { useInnerText: true });
});

test("Prywatny link gościa pokazuje decyzję i powód odmowy", async ({
  page,
  calendar,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillForm(page);
  await page.getByRole("button", { name: "14:30" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page).toHaveURL(/\/status#[a-f0-9-]{36}$/);
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Status rezerwacji" })).toBeInViewport();
  await expect(page.getByLabel("Prywatny link do rezerwacji")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sprawdź status rezerwacji" })).toHaveCount(0);
  const link = page.url();
  expect(new URL(link).hash).toMatch(/^#[a-f0-9-]{36}$/);
  expect(calendar.availability(friday).fullSlots).toContain("14:30");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Kopiuj link" }).click();
  await expect(page.getByText("Skopiowano")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await page.getByRole("button", { name: "Odśwież", exact: true }).click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByRole("button", { name: "Odrzuć" }).click();
  await expect(page.getByText(/Podaj powód odrzucenia/)).toBeVisible();
  await page.getByLabel("Powód odrzucenia").fill("Brak części");
  await expect(page.getByText(/Podaj powód odrzucenia/)).toBeHidden();
  await page.getByRole("button", { name: "Odrzuć" }).click();
  await expect(page.getByText("Brak części")).toBeVisible();
  expect(calendar.availability(friday).fullSlots).not.toContain("14:30");
  await page.reload();
  await expect(page.getByText("Rezerwacja odrzucona")).toBeVisible();
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByRole("button", { name: "Potwierdź wizytę" }).click();
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await expect(page.getByText("Brak części")).toBeHidden();
  await expect(page.getByText("Termin nie jest jeszcze potwierdzony.")).toHaveCount(0);
  await expect(page.getByText("Numer VIN")).toHaveCount(0);
  await expect(page.getByText("Adres e-mail")).toHaveCount(0);
  await page.goto("/status#123");
  await expect(page.getByText(/Nie znaleziono rezerwacji/)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.goto(link);
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await expect(page.getByText("Zgłoszenie wysłane")).toHaveCount(0);
  expect(calendar.posts).toHaveLength(1);
});

test("Prywatny link pokazuje ładowanie i status naprawy od przyjęcia auta", async ({ page, calendar }) => {
  await fillForm(page);
  await page.getByRole("button", { name: "08:00" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  const link = page.url();
  const simulation = page.getByRole("button", { name: "Symulacja" });
  await simulation.click();
  await expect(page.getByRole("button", { name: "Przyjmij pojazd" })).toBeHidden();
  await page.getByRole("button", { name: "Potwierdź wizytę" }).click();
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await expect(page.getByText("04.01.2030, godz. 08:00")).toBeVisible();
  await page.clock.setFixedTime(new Date("2030-01-04T07:13:00Z"));
  await simulation.click();
  await page.getByRole("button", { name: "Przyjmij pojazd" }).click();
  await expect(page.getByRole("heading", { name: "Status naprawy" })).toBeVisible();
  await expect(page.locator("main").getByText("Pojazd został przyjęty")).toBeVisible();
  await expect(page.getByText("Data przyjęcia pojazdu")).toBeVisible();
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeHidden();
  const intake = page.getByText("04.01.2030, godz. 08:13");
  await expect(intake).toBeVisible();
  await expect(page.getByText("Dane kontaktowe")).toBeVisible();

  const status = Promise.withResolvers<void>();
  const details = Promise.withResolvers<void>();
  calendar.beforeStatus = () => status.promise;
  calendar.beforeDetails = () => details.promise;
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("Wczytuję status…").locator(".animate-spin")).toBeVisible();
  status.resolve();
  await expect(intake).toBeVisible();
  await expect(page.getByText("Wczytuję szczegóły…").locator(".animate-spin")).toBeVisible();
  details.resolve();
  await expect(page.getByText("Dane kontaktowe")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2030-01-04T10:00:00Z"));
  for (const label of ["Oczekiwanie na akceptację kosztorysu", "Oczekiwanie na części",
    "Pojazd gotowy do odbioru", "Naprawa odrzucona"]) {
    await simulation.click();
    await page.getByLabel("Etap naprawy").selectOption({ label });
    await page.getByRole("button", { name: "Zmień status naprawy" }).click();
    await expect(page.locator("main").getByText(label, { exact: true })).toBeVisible();
    await expect(intake).toBeVisible();
    await expect(page).toHaveURL(link);
  }
  await expect(page.getByText("Wybierz inny termin")).toHaveCount(0);
});

test("Cofnięcie ze statusu nie przywraca wysłanego formularza", async ({
  page, calendar,
}) => {
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Umów wizytę", exact: true }).click();
  await fillForm(page);
  await page.getByRole("button", { name: "09:30" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  const url = page.url();
  await page.goBack();
  await expect(page).toHaveURL("http://localhost:3000/");
  await page.goForward();
  await expect(page).toHaveURL(url);
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await expect(page.getByText("Zgłoszenie wysłane")).toHaveCount(0);
  expect(calendar.posts).toHaveLength(1);
});

test("Odświeżanie statusu pokazuje komunikat tylko przy błędzie", async ({
  page,
}) => {
  await fillForm(page);
  await page.getByRole("button", { name: "14:30" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  const pending = page.getByText("Oczekuje na decyzję");
  const refresh = page.getByRole("button", { name: "Odśwież", exact: true });
  const warning = page.getByText(/Nie udało się odświeżyć statusu rezerwacji/);
  await expect(pending).toBeVisible();
  await expect(
    page.getByText(/Sprawdzono o|Aktualizacja co 30 sekund/),
  ).toHaveCount(0);
  await expect(warning).toBeHidden();
  await page.route("**/Bookings/status", (route) => route.abort(), { times: 1 });
  await refresh.click();
  await expect(warning).toBeVisible();
  await expect(pending).toBeVisible();
  await refresh.click();
  await expect(warning).toBeHidden();
  await expect(pending).toBeVisible();
});

test("Status jest dostępny z linku, bez wyszukiwarki i pozycji w menu", async ({
  page,
}) => {
  await page.goto("/status");
  await expect(page.getByText(/Otwórz pełny link/)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.locator('header a[href="/status"]')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Otwórz menu" }).click();
  const menu = page.getByRole("dialog");
  await expect(menu.getByRole("link", { name: "Usługi" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Sprawdź status" })).toHaveCount(
    0,
  );
});

test.describe("Panel bez narzędzi symulacji", () => {
  test.use({ controls: false });

  test("Klient zapisuje pojazd bez wizyty na telefonie", async ({
    page,
    calendar,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await register(page, calendar, "auto@example.org");
    await page.getByRole("button", { name: "Dodaj pojazd" }).click();
    await page.getByRole("button", { name: "Powrót do Strefy Klienta" }).click();
    await page.getByRole("button", { name: "Dodaj pojazd" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Marka").fill("Skoda");
    await form.getByLabel("Model").fill("Fabia");
    await expect(
      form.getByRole("button", { name: "Zapisz pojazd" }),
    ).toBeInViewport();
    await form.getByRole("button", { name: "Zapisz pojazd" }).click();
    await expect(
      page.getByRole("button", { name: /Skoda Fabia.*Szczegóły pojazdu/ }),
    ).toBeVisible();
    await page.reload();
    const tile = page.getByRole("button", { name: /Skoda Fabia.*Szczegóły pojazdu/ });
    await tile.click();
    await expect(form.getByLabel("Marka")).not.toBeEditable();
    await expect(form.getByLabel("Model")).not.toBeEditable();
    await expect(form.getByLabel("Nr rejestracyjny")).toHaveValue("");
    await expect(form).toHaveCSS("color-scheme", "dark");
    const surface = await form.evaluate(el => getComputedStyle(el).backgroundColor);
    await expect(form.getByLabel("Rok produkcji")).toHaveCSS("background-color", surface);
    await expect(form.getByLabel("Paliwo")).toHaveCSS("background-color", surface);
    const save = form.getByRole("button", { name: "Zapisz zmiany" });
    const booking = form.getByText("Umów wizytę dla tego pojazdu");
    await expect(save).toBeDisabled();
    await expect(booking).toBeEnabled();
    await expect(booking).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(booking.locator('[data-slot="leadingIcon"]')).toHaveCSS("color", "rgb(255, 255, 255)");
    const locked = await form.getByLabel("Marka").evaluate(el => getComputedStyle(el).backgroundColor);
    expect(locked).not.toBe(surface);
    await expect(save).toHaveCSS("background-color", locked);
    const inactiveColor = await save.evaluate(el => getComputedStyle(el).color);
    expect(inactiveColor).not.toBe("rgb(255, 255, 255)");
    await form.getByLabel("Rok produkcji").fill("2019");
    await form.getByLabel("VIN").fill("abcdefghijkl12345");
    await expect(booking).toBeDisabled();
    await expect(save).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(booking).toHaveCSS("color", inactiveColor);
    await expect(booking).toHaveCSS("background-color", locked);
    await save.click();
    await expect(booking).toBeEnabled();
    await expect(form.getByLabel("VIN")).toHaveValue("ABCDEFGHIJKL12345");
    await expect(form.getByLabel("Rok produkcji")).not.toBeEditable();
    await expect(form.getByLabel("Rok produkcji")).toHaveCSS("background-color", locked);
    await form.getByRole("button", { name: "Powrót do Strefy Klienta" }).click();
    await expect(tile).toContainText("2019");
    await tile.click();
    await expect(form.getByLabel("VIN")).not.toBeEditable();
    await expect(form.getByLabel("Nr rejestracyjny")).toBeEditable();
    await form.getByRole("button", { name: "Powrót do Strefy Klienta" }).click();
    await expect(
      page.getByText("Tu pojawią się Twoje rezerwacje i naprawy."),
    ).toBeVisible();
    expect(calendar.posts).toHaveLength(0);
  });
});

test("Powrót z rezerwacji zależy od zalogowania także bez wybranego auta", async ({ page, calendar }) => {
  await expect(page.getByRole("link", { name: "Powrót na stronę główną" })).toHaveAttribute("href", "/");
  await register(page, calendar, "powrot@example.org");
  await page.getByRole("link", { name: "Umów pierwszą wizytę" }).click();
  await page.getByRole("link", { name: "Powrót do Strefy Klienta" }).click();
  await expect(page.getByRole("heading", { name: "Moje pojazdy" })).toBeVisible();
});

test("Zmiana w warsztacie blokuje nadpisanie i zachowuje pozostałe wpisy klienta", async ({ page, calendar }) => {
  await register(page, calendar, "dane@example.org");
  await page.getByRole("button", { name: "Dodaj pojazd" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Marka").fill("Ford");
  await form.getByLabel("Model").fill("Focus");
  await form.getByRole("button", { name: "Zapisz pojazd" }).click();
  const tile = page.getByRole("button", { name: /Ford Focus.*Szczegóły pojazdu/ });
  await expect(tile).toBeVisible();
  const car = calendar.vehicles[0];
  Object.assign(car, { fuelType: "Diesel", mileage: 95000 });
  await tile.click();
  await expect(form.getByLabel("Paliwo")).toHaveValue("Diesel");
  await expect(form.getByText(/95\s000 km/)).toBeVisible();
  await form.getByLabel("Rok produkcji").fill("2019");
  await form.getByLabel("Nr rejestracyjny").fill("gka 12345");
  car.year = 2020;
  const save = form.getByRole("button", { name: "Zapisz zmiany" });
  await save.click();
  await expect(form.getByText(/Dane pojazdu się zmieniły/)).toBeVisible();
  await expect(form.getByLabel("Rok produkcji")).toHaveValue("2020");
  await expect(form.getByLabel("Rok produkcji")).not.toBeEditable();
  await expect(form.getByLabel("Nr rejestracyjny")).toHaveValue("gka 12345");
  expect(car.licensePlate).toBe("BRAK");
  await save.click();
  await expect(form.getByLabel("Nr rejestracyjny")).toHaveValue("GKA 12345");
  await expect(form.getByLabel("Nr rejestracyjny")).not.toBeEditable();
});

test("Doradca widzi rezerwację nowego klienta i tworzy zlecenie przy przyjęciu", async ({ page, calendar }) => {
  calendar.enableAdvisor();
  await register(page, calendar, "ewa@example.org");
  await page.goto("/rezerwacja");
  await expect(page.getByPlaceholder("Jan Kowalski")).toHaveValue("Ewa Kowalska");
  await page.getByPlaceholder("np. Audi").fill("Ford");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Focus");
  await book(page, "08:00");
  await page.goto("/konto");
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/logowanie");
  await expect(page.getByRole("button", { name: "Zaloguj się" })).toBeEnabled();
  await page.getByLabel("Adres e-mail").fill(demo.advisor);
  await page.getByLabel("Hasło", { exact: true }).fill(demo.password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/panel$/);
  await page.getByRole("button", { name: /Rezerwacje.*Do decyzji.*1/ }).click();
  const queue = page.getByRole("dialog", { name: "Rezerwacje" });
  await expect(queue.getByText("Ford Focus")).toBeVisible();
  await expect(queue.getByText(/Ewa Kowalska.*500600700/)).toBeVisible();
  await expect(queue.getByText("Test pojazdu")).toBeVisible();
  await test.info().attach("Rezerwacje", { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
  await queue.getByRole("button", { name: "Potwierdź wizytę" }).click();
  await queue.getByRole("button", { name: "Przyjmij pojazd" }).click();
  await queue.getByLabel(/Przebieg/).fill("54321");
  await queue.getByRole("button", { name: "Utwórz zlecenie" }).click();
  await expect(queue).toBeHidden();
  await expect(page.getByRole("heading", { name: "Zlecenie ZL/2030/001" })).toBeVisible();
  await page.getByRole("button", { name: /Rezerwacje.*0/ }).click();
  await expect(queue.getByText(/Brak rezerwacji/)).toBeVisible();
});

test("Rejestracja i rezerwacja dla pojazdu z konta klienta", async ({
  page,
  calendar,
}) => {
  await register(page, calendar, "ewa@example.org");
  await expect(page.getByRole("button", { name: "Symulacja" })).toHaveCount(0);
  await page.getByRole("button", { name: "Dodaj pojazd" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Marka").fill("Audi");
  await form.getByLabel("Model").fill("Q3");
  await form.getByLabel("Nr rejestracyjny").fill("gka 12345");
  await form.getByLabel("Paliwo").selectOption("Diesel");
  await form.getByLabel("Skrzynia biegów").selectOption("Manualna");
  await form.getByRole("button", { name: "Zapisz pojazd" }).click();
  await expect(form).toBeHidden();
  await expect(
    page.getByText("Tu pojawią się Twoje rezerwacje i naprawy."),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(/GKA 12345.*Diesel/)).toBeVisible();
  await page.getByRole("button", { name: /Audi Q3.*Szczegóły pojazdu/ }).click();
  await expect(form.getByLabel("Paliwo")).toHaveValue("Diesel");
  await expect(form.getByLabel("Paliwo")).not.toBeEditable();
  await expect(form).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const save = form.getByRole("button", { name: "Zapisz zmiany" });
  const locked = await save.evaluate(el => getComputedStyle(el).backgroundColor);
  await expect(form.getByLabel("Paliwo")).toHaveCSS("background-color", locked);
  await expect(form.getByLabel("Marka")).toHaveCSS("background-color", locked);
  await expect(form.getByLabel("Rok produkcji")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const booking = form.getByRole("link", { name: "Umów wizytę dla tego pojazdu" });
  await expect(booking).toHaveCSS("color", "rgb(255, 255, 255)");
  await booking.click();
  await expect(page.getByRole("link", { name: "Powrót do Strefy Klienta" })).toHaveAttribute("href", "/konto");
  await expect(page.getByPlaceholder("np. Audi")).toHaveValue("Audi");
  await expect(page.getByPlaceholder("np. Q3 2.0 TDI")).toHaveValue("Q3");
  await expect(page.getByPlaceholder("Jan Kowalski")).toHaveValue(
    "Ewa Kowalska",
  );
  await expect(page.getByPlaceholder("500 600 700")).toHaveValue("500600700");
  const first = await book(page, "08:00");
  const summary = page.getByRole("region", { name: "Szczegóły zgłoszenia" });
  await expect(summary.getByText("ewa@example.org")).toBeVisible();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await expect(summary.getByText("GKA 12345")).toBeVisible();
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByRole("button", { name: "Potwierdź wizytę" }).click();
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await page.goto("/konto");
  await page.getByRole("link", { name: "Umów inny pojazd" }).click();
  await page.getByPlaceholder("np. Audi").fill("Ford");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Focus");
  const second = await book(page, "11:00");
  expect(first).not.toBe(second);
  await page.getByRole("link", { name: "Strefa Klienta", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Audi Q3.*Szczegóły pojazdu/ }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: /Ford Focus.*Szczegóły pojazdu/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Oczekuje na decyzję.*Ford Focus/ }),
  ).toHaveAttribute("href", "/status" + new URL(second).hash);
  await page.getByRole("link", { name: /Rezerwacja potwierdzona/ }).click();
  await expect(page).toHaveURL(first);
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByRole("button", { name: "Przyjmij pojazd" }).click();
  await expect(page.getByRole("heading", { name: "Status naprawy" })).toBeVisible();
  await page.goto("/konto");
  const visits = page.getByRole("region", { name: "Moje wizyty" });
  await expect(visits.getByRole("link")).toHaveCount(2);
  await expect(visits.getByText("Rezerwacja potwierdzona")).toHaveCount(0);
  await expect(visits.getByText("Audi Q3")).toHaveCount(1);
  const repair = visits.getByRole("link", { name: /Pojazd został przyjęty.*Audi Q3/ });
  await expect(repair).toHaveAttribute("href", "/status" + new URL(first).hash);
  await expect(repair).toContainText("Przyjęcie");
  await repair.click();
  await expect(page.getByRole("heading", { name: "Status naprawy" })).toBeVisible();
});

test("Symulacja oddziela konta i przywraca dane po ponownym logowaniu", async ({
  page,
  calendar,
}) => {
  await page.goto("/konto");
  await page.getByLabel("Adres e-mail").fill("ewa@example.org");
  await page.getByLabel("Hasło").fill("Testowe123");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByText(/Nieprawidłowy e-mail lub hasło/)).toBeVisible();
  await register(page, calendar, "ewa@example.org");
  await page.getByRole("link", { name: "Umów pierwszą wizytę" }).click();
  await page.getByPlaceholder("np. Audi").fill("Toyota");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Yaris");
  const link = await book(page, "09:30");
  await page.getByRole("link", { name: "Strefa Klienta", exact: true }).click();
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await register(page, calendar, "inna@example.org");
  await expect(page.getByText(/Toyota/)).toHaveCount(0);
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await page.goto("/konto");
  await page.getByLabel("Adres e-mail").fill("ewa@example.org");
  await page.getByLabel("Hasło").fill("InneHaslo123");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByText(/Nieprawidłowy e-mail lub hasło/)).toBeVisible();
  await page.getByLabel("Hasło").fill("Testowe123");
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(
    page.getByRole("button", { name: /Toyota Yaris.*Szczegóły pojazdu/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Oczekuje na decyzję/ }),
  ).toHaveAttribute("href", "/status" + new URL(link).hash);
});
