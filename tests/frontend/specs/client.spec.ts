import type { Page } from "@playwright/test";
import { test, expect, fillForm, friday } from "../booking";

test.use({ controls: true });

async function fillRegistration(page: Page, email: string) {
  await page.goto("/konto");
  await page.getByRole("link", { name: "Załóż konto" }).click();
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
  await page.getByRole("button", { name: "Wyślij kod" }).click();
  const code = page.getByLabel("Kod z wiadomości e-mail");
  await expect(code).toBeVisible();
  await code.fill(calendar.mailCode);
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(
    page.getByText("Nie masz jeszcze rezerwacji na tym koncie."),
  ).toBeVisible();
}

test("Rejestracja wymaga zgodnych haseł i kodu z poczty", async ({
  page,
  calendar,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillRegistration(page, "mail@example.org");
  await page.getByLabel("Powtórz hasło").fill("Niezgodne1");
  await page.getByRole("button", { name: "Wyślij kod" }).click();
  await expect(page.getByText("Hasła muszą być identyczne.")).toBeVisible();
  expect(calendar.mailCode).toBe("");
  await page.getByLabel("Powtórz hasło").fill("Testowe123");
  await expect(page.getByText("Hasła muszą być identyczne.")).toBeHidden();
  await page.getByRole("button", { name: "Wyślij kod" }).click();
  const code = page.getByLabel("Kod z wiadomości e-mail");
  await expect(code).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Wyślij ponownie/ }),
  ).toBeDisabled();
  expect(calendar.mailCode).toMatch(/^[0-9]{6}$/);
  await code.fill(calendar.mailCode === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(page.getByText(/Kod jest błędny/)).toBeVisible();
  await code.fill(calendar.mailCode);
  await page.getByRole("button", { name: "Potwierdź i utwórz konto" }).click();
  await expect(page.getByText("Moje pojazdy")).toBeVisible();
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
  await expect(page.getByRole("link", { name: /Audi Q3.*Umów wizytę/ })).toHaveCount(1);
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
    await register(page, calendar, "auto@example.org");
    await page.getByRole("button", { name: "Dodaj pojazd" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Marka").fill("Skoda");
    await form.getByLabel("Model").fill("Fabia");
    await expect(
      form.getByRole("button", { name: "Zapisz pojazd" }),
    ).toBeInViewport();
    await form.getByRole("button", { name: "Zapisz pojazd" }).click();
    await expect(
      page.getByRole("link", { name: /Skoda Fabia.*Umów wizytę/ }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("link", { name: /Skoda Fabia.*Umów wizytę/ }),
    ).toBeVisible();
    await expect(
      page.getByText("Nie masz jeszcze rezerwacji na tym koncie."),
    ).toBeVisible();
    expect(calendar.posts).toHaveLength(0);
  });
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
    page.getByText("Nie masz jeszcze rezerwacji na tym koncie."),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(/GKA 12345.*Diesel/)).toBeVisible();
  await page.getByRole("link", { name: /Audi Q3.*Umów wizytę/ }).click();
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
  await page.getByRole("link", { name: "Umów inne auto" }).click();
  await page.getByPlaceholder("np. Audi").fill("Ford");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Focus");
  const second = await book(page, "11:00");
  expect(first).not.toBe(second);
  await page.getByRole("link", { name: "Strefa Klienta", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /Audi Q3.*Umów wizytę/ }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: /Ford Focus.*Umów wizytę/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Oczekuje na decyzję.*Ford Focus/ }),
  ).toHaveAttribute("href", "/status" + new URL(second).hash);
  await page.getByRole("link", { name: /Rezerwacja potwierdzona/ }).click();
  await expect(page).toHaveURL(first);
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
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
    page.getByRole("link", { name: /Toyota Yaris.*Umów wizytę/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Oczekuje na decyzję/ }),
  ).toHaveAttribute("href", "/status" + new URL(link).hash);
});
