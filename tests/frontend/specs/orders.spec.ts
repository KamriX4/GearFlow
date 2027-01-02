import type { Locator, Page } from "@playwright/test";
import { test, expect, fillForm } from "../booking";
import { demo } from "../orders";
import { demoLoginControls } from "../simulationControls";

test.use({ autoOpenBooking: false });

async function login(page: Page, email: string, password: string = demo.password) {
  await page.goto("/logowanie");
  const button = page.getByRole("button", { name: "Zaloguj się" });
  await expect(button).toBeEnabled();
  await page.getByLabel("Adres e-mail").fill(email);
  await page.getByLabel("Hasło").fill(password);
  await button.click();
  await expect(page).toHaveURL(email === demo.advisor ? /\/panel$/ : /\/konto$/);
}

test.beforeEach(({ calendar }) => calendar.seedDemo());

test("Doradca odrzuca rezerwację gościa na telefonie i podaje powód", async ({ page }) => {
  await page.goto("/rezerwacja");
  await expect(page.getByRole("button", { name: "08:00" })).toBeVisible();
  await fillForm(page);
  await page.getByRole("button", { name: "08:00" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page).toHaveURL(/\/status#[a-f0-9-]{36}$/);
  const status = page.url();
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page, demo.advisor);
  await page.getByRole("button", { name: /Rezerwacje.*Do decyzji.*1/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Osoba Testowa/)).toBeVisible();
  await dialog.getByRole("button", { name: "Odrzuć" }).click();
  const confirm = dialog.getByRole("button", { name: "Potwierdź odrzucenie" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel("Powód odrzucenia").fill("Brak wolnego stanowiska");
  await test.info().attach("Rezerwacje na telefonie", { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
  await confirm.click();
  await expect(dialog.getByText(/Brak rezerwacji/)).toBeVisible();
  await page.goto(status);
  await expect(page.getByText(/Brak wolnego stanowiska/)).toBeVisible();
});

test("Klient zapisuje profil i potwierdza zmianę e-mail na obu adresach", async ({ page, calendar }) => {
  await login(page, demo.client);
  const settings = page.getByRole("button", { name: "Ustawienia konta" });
  const photo = await page.getByRole("button", { name: /Audi A6.*Szczegóły pojazdu/ }).locator('[class*="car"]').first().screenshot();
  await settings.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Imię").fill("Anita");
  await dialog.getByLabel("Telefon").fill("511222333");
  const file = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Dodaj zdjęcie" }).click();
  await (await file).setFiles({ name: "avatar.png", mimeType: "image/png", buffer: photo });
  await expect(dialog.getByAltText("Podgląd zdjęcia")).toHaveCSS("width", "64px");
  await test.info().attach("Ustawienia", { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
  await dialog.getByRole("button", { name: "Zapisz dane" }).click();
  await expect(page.getByRole("heading", { name: "Anita Nowak" })).toBeVisible();
  await page.reload();
  await expect(settings.getByAltText("Zdjęcie profilowe")).toBeVisible();
  await settings.click();
  await expect(dialog.getByLabel("Telefon")).toHaveValue("511222333");
  await dialog.getByRole("button", { name: "E-mail" }).click();
  const next = "anita@example.test";
  await dialog.getByLabel("Obecne hasło").fill(demo.password);
  await dialog.getByLabel("Nowy adres e-mail").fill(next);
  await dialog.getByRole("button", { name: "Wyślij kod" }).click();
  for (const address of [demo.client, next]) {
    await expect(dialog.getByRole("status")).toContainText(address);
    await dialog.getByLabel("Kod z wiadomości e-mail").fill(calendar.mailCode);
    await dialog.getByRole("button", { name: "Potwierdź kod" }).click();
  }
  await expect(page).toHaveURL(/\/logowanie$/);
  await login(page, next);
  await expect(page.getByRole("heading", { name: "Anita Nowak" })).toBeVisible();
});

test("Doradca zmienia hasło po podaniu kodu i loguje się ponownie", async ({ page, calendar }) => {
  await login(page, demo.advisor);
  await page.getByRole("button", { name: "Ustawienia konta" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Hasło" }).click();
  const next = "NoweTestowe123!";
  await dialog.getByLabel("Obecne hasło").fill(demo.password);
  await dialog.getByLabel("Nowe hasło", { exact: true }).fill(next);
  await dialog.getByLabel("Powtórz nowe hasło").fill(next);
  await dialog.getByRole("button", { name: "Wyślij kod" }).click();
  await expect(dialog.getByRole("status")).toContainText(demo.advisor);
  const input = dialog.getByLabel("Kod z wiadomości e-mail");
  await input.fill(calendar.mailCode === "000000" ? "111111" : "000000");
  await dialog.getByRole("button", { name: "Potwierdź kod" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await input.fill(calendar.mailCode);
  await dialog.getByRole("button", { name: "Potwierdź kod" }).click();
  await expect(page).toHaveURL(/\/logowanie$/);
  await login(page, demo.advisor, next);
});

async function visibleBackground(locator: Locator) {
  return locator.evaluate(element => {
    for (let node: Element | null = element; node; node = node.parentElement) {
      const color = getComputedStyle(node).backgroundColor;
      if (color !== "rgba(0, 0, 0, 0)") return color;
    }
    return "transparent";
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`Spójne tło strony, menu, stopki i kart w motywie ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1240, height: 760 });
    await page.emulateMedia({ colorScheme: theme });
    const surface = theme === "light" ? "rgb(255, 255, 255)" : "rgb(19, 19, 20)";
    const background = theme === "light" ? "rgb(246, 247, 249)" : "rgb(27, 28, 29)";
    const header = page.getByRole("banner");
    async function checkLayout(title: string, ...cards: Locator[]) {
      const heading = page.getByRole("heading", { name: title, exact: true });
      await expect(heading).toBeVisible();
      await expect(header).toHaveCSS("background-color", /(?:\/ |, )0\.8\)$/);
      await expect(header).toHaveCSS("backdrop-filter", /blur\([1-9][\d.]*px\)/);
      await expect(page.getByRole("contentinfo")).toHaveCSS("background-color", surface);
      expect(await visibleBackground(heading)).toBe(background);
      for (const card of cards) await expect(card).toHaveCSS("background-color", surface);
    }
    const cardWith = (text: string) => page.locator('[data-slot="root"]:has(> [data-slot="body"])')
      .filter({ has: page.getByRole("heading", { name: text, exact: true }) }).last();
    await login(page, demo.client);
    const visit = page.getByRole("region", { name: "Moje wizyty" }).getByRole("link");
    await checkLayout("Anna Nowak", page.getByRole("button", { name: /Audi A6.*Szczegóły pojazdu/ }), visit);
    await visit.click();
    await checkLayout("Status naprawy", cardWith("Pojazd"), cardWith("Kosztorys"), cardWith("Rozmowa z doradcą"));
    await page.goto("/rezerwacja");
    await expect(page.getByRole("button", { name: "Serwis olejowy" })).toBeVisible();
    await checkLayout("Rezerwacja wizyty w serwisie", cardWith("Dane pojazdu"), cardWith("Podsumowanie wizyty"));
    await page.evaluate(() => window.scrollTo({ top: 225, behavior: "instant" }));
    await expect(header).toBeInViewport({ ratio: 1 });
    await test.info().attach("Menu po przewinięciu", { body: await header.screenshot(), contentType: "image/png" });
    await login(page, demo.advisor);
    await expect(page.getByRole("button", { name: /Wszystkie zlecenia/ })).toHaveCSS("background-color", surface);
    await expect(cardWith("Kosztorys")).toHaveCSS("background-color", surface);
    expect(await visibleBackground(page.getByRole("heading", { name: "Panel doradcy" }))).toBe(surface);
    expect(await visibleBackground(page.getByRole("region", { name: "Filtry zleceń" }))).toBe(background);
    const order = page.getByRole("button", { name: /ZL.*Audi A6/ });
    await expect(order).toHaveCSS("background-color", surface);
    await expect(order).toHaveCSS("border-top-color", "rgb(255, 85, 16)");
    await page.getByRole("button", { name: "Nowa wersja" }).click();
    const price = page.getByLabel("Cena netto").first();
    await expect(price).toHaveCSS("background-color", surface);
    await expect(page.locator("fieldset").filter({ has: page.getByLabel("Cena netto") }).first()).toHaveCSS("background-color", background);
    await price.scrollIntoViewIfNeeded();
    await test.info().attach("Kosztorys", { body: await page.screenshot(), contentType: "image/png" });
    const toggle = page.getByRole("button", { name: "Przełącz motyw" });
    const sun = toggle.locator('[class*="sun"]');
    const moon = toggle.locator('[class*="moon"]');
    await expect(theme === "dark" ? sun : moon).toBeVisible();
    await expect(theme === "dark" ? moon : sun).toBeHidden();
    await toggle.click();
    await expect(theme === "dark" ? moon : sun).toBeVisible();
    await expect(theme === "dark" ? sun : moon).toBeHidden();
  });
}

test("Autouzupełnianie kont testowych działa po wylogowaniu i odświeżeniu", async ({ page }) => {
  await page.addInitScript(demoLoginControls, demo);
  await page.goto("/logowanie");
  const group = page.getByRole("group", { name: "Konto testowe" });
  const email = page.getByLabel("Adres e-mail");
  const password = page.getByLabel("Hasło", { exact: true });
  const loginButton = page.getByRole("button", { name: "Zaloguj się" });
  await expect(email).toHaveValue(demo.client);
  await expect(password).toHaveValue(demo.password);
  await loginButton.click();
  await expect(page).toHaveURL(/\/konto$/);
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page).toHaveURL("/");
  await page.getByRole("banner").getByRole("link", { name: "Strefa Klienta" }).click();
  await expect(page).toHaveURL(/\/logowanie$/);
  await group.getByRole("button", { name: "Doradca" }).click();
  await expect(email).toHaveValue(demo.advisor);
  await page.reload();
  await expect(email).toHaveValue(demo.advisor);
  await expect(password).toHaveValue(demo.password);
  await loginButton.click();
  await expect(page).toHaveURL(/\/panel$/);
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await group.getByRole("button", { name: "Klient" }).click();
  await expect(email).toHaveValue(demo.client);
  await page.getByRole("link", { name: "Załóż konto" }).click();
  await expect(page).toHaveURL(/\/rejestracja$/);
  await expect(group).toHaveCount(0);
  await expect(email).toHaveValue("");
  await expect(password).toHaveValue("");
});

test("Dashboard doradcy filtruje zlecenia i pozwala wybrać je na telefonie", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await login(page, demo.advisor);
  const order = page.getByRole("heading", { name: /Zlecenie ZL/ });
  await expect(order).toBeVisible();
  await page.getByRole("button", { name: "Przełącz motyw" }).click();
  await page.getByRole("button", { name: /Do odbioru 0/ }).click();
  await expect(page.getByText("Brak zleceń w tej kategorii.")).toBeVisible();
  await page.getByRole("button", { name: /Czekają na decyzję 1/ }).click();
  await expect(order).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Lista zleceń" }).click();
  await page.getByRole("button", { name: /ZL.*Audi A6/ }).click();
  await expect(page.getByRole("textbox", { name: "Szukaj zleceń" })).toHaveCount(0);
  await expect(order).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("Dzwonek z 10 powiadomieniami otwiera tę samą wizytę z pojazdem na górze", async ({ page }) => {
  await login(page, demo.advisor);
  for (let i = 1; i <= 5; i++) {
    const text = "Informacja nr " + i;
    await page.getByLabel("Wiadomość", { exact: true }).fill(text);
    await page.getByRole("button", { name: "Wyślij wiadomość" }).click();
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await login(page, demo.client);
  const visit = page.getByRole("region", { name: "Moje wizyty" }).getByRole("link");
  await expect(visit).toBeVisible();
  const href = await visit.getAttribute("href");
  const bell = page.getByRole("button", { name: /Powiadomienia/ });
  await expect(bell).toHaveText("10");
  await page.getByRole("button", { name: "Przełącz motyw" }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  const badge = bell.getByText("10", { exact: true });
  const box = (await badge.boundingBox())!;
  expect(box.width).toBe(box.height);
  await expect(badge).toHaveCSS("place-items", "center");
  const account = page.getByRole("link", { name: "Strefa Klienta", exact: true });
  expect(box.x + box.width).toBeLessThan((await account.boundingBox())!.x);
  await page.setViewportSize({ width: 1440, height: 960 });
  await bell.click();
  const link = page.getByRole("link", { name: /Informacja nr 5/ });
  await expect(link).toHaveAttribute("href", href!);
  await link.click();
  await expect(page.getByRole("heading", { name: "Status naprawy" })).toBeVisible();
  const vehicle = page.getByRole("heading", { name: "Pojazd", exact: true });
  const estimate = page.getByRole("heading", { name: "Kosztorys", exact: true });
  await expect(estimate).toBeVisible();
  expect((await vehicle.boundingBox())!.y).toBeLessThan((await estimate.boundingBox())!.y);
  const chat = page.getByRole("heading", { name: "Rozmowa z doradcą" });
  expect((await chat.boundingBox())!.x).toBeGreaterThan(720);
});

test("Gotowe konto klienta ma jedną wizytę, powiadomienia i kosztorys", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, demo.client);
  await expect(page.getByRole("button", { name: /Audi A6.*Szczegóły pojazdu/ })).toHaveCount(1);
  const visits = page.getByRole("region", { name: "Moje wizyty" });
  await expect(visits.getByRole("link")).toHaveCount(1);
  const bell = page.getByRole("button", { name: /Powiadomienia/ });
  await expect(bell).toHaveText("5");
  await bell.click();
  const list = page.getByRole("region", { name: "Powiadomienia" });
  await expect(list.getByText("Kosztorys do akceptacji · wersja 1")).toBeVisible();
  await expect(list.getByText(/wystarczy wymiana/)).toBeVisible();
  await expect(list.getByRole("time").first()).toContainText("03.01.2030");
  await list.getByRole("button", { name: "Oznacz jako przeczytane" }).click();
  await expect(list.getByRole("button")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(bell).toHaveText("");
  await visits.getByRole("link", { name: /ZL\/2030\/001/ }).click();
  await expect(page.getByRole("heading", { name: "Zlecenie ZL/2030/001" })).toBeVisible();
  await expect(page.getByText(/Zużyte przednie/)).toBeVisible();
  const vehicle = page.getByRole("heading", { name: "Pojazd", exact: true });
  const estimate = page.getByRole("heading", { name: "Kosztorys", exact: true });
  expect((await vehicle.boundingBox())!.y).toBeLessThan((await estimate.boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: /Akceptuję 430,50/ }).click();
  await expect(page.getByText(/Wersja 1 · Zaakceptowany/)).toBeVisible();
  await page.getByLabel("Wiadomość", { exact: true }).fill("Proszę o informację po naprawie.");
  await page.getByRole("button", { name: "Wyślij wiadomość" }).click();
  await expect(page.getByText("Proszę o informację po naprawie.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Wersja 1 · Zaakceptowany/)).toBeVisible();
  await expect(bell).toHaveText("");
  await expect(page.getByRole("button", { name: /Akceptuję/ })).toHaveCount(0);
});

test("Doradca wysyła nową wersję i odpowiedź, klient odrzuca wycenę", async ({ page }) => {
  await login(page, demo.advisor);
  await expect(page.getByRole("link", { name: "Panel doradcy" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Powiadomienia/ })).toHaveCount(0);
  await page.getByLabel("Diagnoza", { exact: true }).fill("Szkic diagnozy");
  await page.getByRole("button", { name: "Nowa wersja" }).click();
  await page.getByLabel("Cena netto").first().fill("100");
  await page.getByLabel("Komentarz do kosztorysu").fill("Tańszy komplet.");
  await page.getByRole("button", { name: "Wyślij do akceptacji" }).click();
  await expect(page.getByText(/Wersja 2 · Do akceptacji/)).toBeVisible();
  await expect(page.getByLabel("Diagnoza", { exact: true })).toHaveValue("Szkic diagnozy");
  await page.getByLabel("Wiadomość", { exact: true }).fill("Mamy zamiennik.");
  await page.getByRole("button", { name: "Wyślij wiadomość" }).click();
  await expect(page.getByText("Mamy zamiennik.")).toBeVisible();
  await page.getByRole("button", { name: "Wyloguj się" }).click();
  await expect(page).toHaveURL(/\/logowanie$/);
  await login(page, demo.client);
  await page.getByRole("button", { name: /Powiadomienia/ }).click();
  await page.getByRole("link", { name: /Mamy zamiennik/ }).click();
  await expect(page.getByRole("button", { name: /Powiadomienia/ })).toHaveText("6");
  await expect(page.getByRole("button", { name: /Akceptuję 307,50/ })).toBeVisible();
  await expect(page.getByText(/Wersja 1 · Zastąpiony/)).toBeVisible();
  await page.getByRole("button", { name: "Odrzuć kosztorys" }).click();
  await expect(page.getByText(/Wersja 2 · Odrzucony/)).toBeVisible();
});

test("Panel doradcy zapisuje diagnozę, zakończenie prac i eksport zatwierdzonej wersji", async ({ page }) => {
  await login(page, demo.client);
  await page.getByRole("region", { name: "Moje wizyty" }).getByRole("link").click();
  await page.getByRole("button", { name: /Akceptuję/ }).click();
  await expect(page.getByText(/Wersja 1 · Zaakceptowany/)).toBeVisible();
  await login(page, demo.advisor);
  await page.getByLabel("Etap naprawy").selectOption("Ready");
  await page.getByLabel("Wykonane prace").fill("Wymieniono klocki.");
  await page.getByRole("button", { name: "Zapisz przebieg naprawy" }).click();
  await expect(page.getByText("Zapisano przebieg naprawy")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Pobierz dane do ERP/ }).click();
  expect((await download).suggestedFilename()).toBe("GearFlow-1-v1.json");
  await login(page, demo.client);
  await page.getByRole("button", { name: /Powiadomienia/ }).click();
  await page.getByRole("region", { name: "Powiadomienia" }).getByRole("link", { name: /gotowy do odbioru/ }).click();
  await expect(page.getByText("Wymieniono klocki.")).toBeVisible();
});
