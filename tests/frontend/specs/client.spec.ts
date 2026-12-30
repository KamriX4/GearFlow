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
  await page.getByText("Potwierdź rezerwację").click();
  await expect(page.getByText("Zgłoszenie przyjęte!")).toBeVisible();
  return page.getByLabel("Prywatny link do rezerwacji").inputValue();
}

test("Prywatny link gościa pokazuje decyzję i powód odmowy", async ({
  page,
  calendar,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillForm(page);
  await page.getByRole("button", { name: "14:30" }).click();
  await page.getByText("Potwierdź rezerwację").click();
  const link = await page
    .getByLabel("Prywatny link do rezerwacji")
    .inputValue();
  expect(new URL(link).hash).toMatch(/^#[a-f0-9-]{36}$/);
  expect(calendar.availability(friday).fullSlots).toContain("14:30");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Kopiuj link" }).click();
  await expect(page.getByText("Skopiowano")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await expect(
    page.getByRole("link", { name: "Sprawdź status rezerwacji" }),
  ).toBeInViewport();
  await page.getByRole("link", { name: "Sprawdź status rezerwacji" }).click();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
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
  await page.goto("/status#123");
  await expect(page.getByText(/Nie znaleziono rezerwacji/)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await page.goto(link);
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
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
  await page.getByRole("link", { name: "Sprawdź status rezerwacji" }).click();
  await expect(page.getByText("Oczekuje na decyzję")).toBeVisible();
  await page.getByRole("button", { name: "Symulacja" }).click();
  await page.getByRole("button", { name: "Potwierdź wizytę" }).click();
  await expect(page.getByText("Rezerwacja potwierdzona")).toBeVisible();
  await page.goto("/konto");
  await page.getByRole("link", { name: "Umów inne auto" }).click();
  await page.getByPlaceholder("np. Audi").fill("Ford");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Focus");
  const second = await book(page, "11:00");
  expect(first).not.toBe(second);
  await page.getByText("Przejdź do Strefy Klienta").click();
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
  await page.getByText("Przejdź do Strefy Klienta").click();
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
