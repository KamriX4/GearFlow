import { test, expect, fillForm, friday, monday, full } from "../booking";

test("Walidacja po próbie wysłania prowadzi do pól i znika po poprawieniu danych", async ({
  page,
  calendar,
}) => {
  const summary = page.getByRole("alert").filter({ hasText: "Aby wysłać formularz" });
  const description = page.getByPlaceholder(/Opisz krótko/);
  const brand = page.getByPlaceholder("np. Audi");
  const submit = page.getByText("Wyślij zgłoszenie");
  await expect(summary).toHaveCount(0);
  await description.fill("abc");
  await description.blur();
  await expect(page.getByText(/Opisz problem/)).toHaveCount(0);
  await submit.click();
  await expect(summary).toBeVisible();
  const service = page.getByRole("button", { name: "Serwis olejowy" });
  await expect(service).toBeFocused();
  await expect(service).toBeInViewport({ ratio: 1 });
  await service.click();
  await expect(summary.getByText(/kategorię usługi/)).toHaveCount(0);
  await submit.click();
  await expect(description).toBeFocused();
  await expect(description).toHaveAccessibleDescription(/Opisz problem/);
  await description.fill("Serwis testowy");
  await summary.getByRole("button", { name: "Podaj markę pojazdu." }).click();
  await expect(brand).toBeFocused();
  await expect(brand).toBeInViewport({ ratio: 1 });
  await brand.fill("Auto");
  await page.getByPlaceholder("np. Q3 2.0 TDI").fill("Model");
  await page.getByPlaceholder("Jan Kowalski").fill("Osoba Testowa");
  await page.getByPlaceholder("500 600 700").fill("000000000");
  await summary.getByRole("button", { name: /Wybierz godzinę/ }).click();
  const slot = page.getByRole("button", { name: "08:00" });
  await expect(slot).toBeFocused();
  await slot.click();
  await expect(summary).toHaveCount(0);
  expect(calendar.posts).toHaveLength(0);
  await submit.click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  expect(calendar.posts).toHaveLength(1);
});

test("Walidacja na telefonie przewija do błędu i pozwala przejść do kolejnego", async ({
  page,
  calendar,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillForm(page);
  const phone = page.getByPlaceholder("500 600 700");
  await phone.fill("123");
  await page.getByLabel("Planowany dzień").fill("");
  await page.getByText("Wyślij zgłoszenie").click();
  const date = page.getByLabel("Planowany dzień");
  await expect(date).toBeFocused();
  await expect(date).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: /Wybierz godzinę/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Podaj poprawny numer telefonu/ }).click();
  await expect(phone).toBeFocused();
  await expect(phone).toBeInViewport({ ratio: 1 });
  expect(calendar.posts).toHaveLength(0);
});

test("Formularz pokazuje dziewięć kategorii i pozwala wybrać kilka usług", async ({
  page,
}) => {
  for (const name of [
    "Serwis olejowy",
    "Silnik i osprzęt",
    "Klimatyzacja",
    "Rozrząd i napęd",
    "Diagnostyka",
    "Elektronika",
    "Układ hamulcowy",
    "Zawieszenie i układ kierowniczy",
    "Inne / Nietypowa usterka",
  ]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Klimatyzacja" }).click();
  await page.getByRole("button", { name: "Układ hamulcowy" }).click();
  await expect(page.getByText("Wybrane obszary (2)")).toBeVisible();
});

test("Dwie wizyty o 08:00 i jedna o 14:30 blokują godziny, piąta zamyka dzień", async ({
  page,
  calendar,
}) => {
  test.setTimeout(180000);
  const times = ["08:00", "08:00", "14:30", "11:00", "11:00"];
  for (const [index, time] of times.entries()) {
    await fillForm(page);
    await page.getByRole("button", { name: time }).click();
    await page.getByText("Wyślij zgłoszenie").click();
    await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
    const n = index + 1;
    expect(calendar.posts).toHaveLength(n);
    expect(calendar.posts[index]).toBe(friday + "T" + time + ":00");
    await page.locator('header a[href="/"]').first().click();
    await page
      .getByRole("main")
      .getByRole("link", { name: "Umów wizytę", exact: true })
      .click();
    if (n === 5) break;

    await expect(
      page.getByText("Wolne miejsca: " + (5 - n)),
    ).toBeVisible();
    if (n >= 2)
      await expect(page.getByRole("button", { name: "08:00" })).toBeDisabled();
    if (n >= 3)
      await expect(page.getByRole("button", { name: "14:30" })).toBeDisabled();
  }
  await expect(
    page.getByText("Brak wolnych miejsc", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Wyślij zgłoszenie")).toBeDisabled();
});

test("Skrytka w piątek pozwala wrócić z pełnego poniedziałku", async ({
  page,
  calendar,
}) => {
  calendar.days.set(monday, full);
  await fillForm(page);
  await expect(page.getByLabel("Planowany dzień")).toHaveValue(friday);
  const locker = page.getByRole("button", { name: /Zostawię auto/ });
  const submit = page.getByText("Wyślij zgłoszenie");
  await locker.click();
  await expect(locker).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("Brak wolnych miejsc", { exact: true }),
  ).toBeVisible();
  await expect(submit).toBeDisabled();
  await locker.click();
  await expect(locker).toHaveAttribute("aria-pressed", "false");
  const slot = page.getByRole("button", { name: "08:00" });
  await expect(slot).toBeEnabled();
  await slot.click();
  await submit.click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  expect(calendar.posts).toEqual([friday + "T08:00:00"]);
});

test("Weekend rezerwuje pierwszy wolny termin w poniedziałek", async ({
  page,
  calendar,
}) => {
  calendar.days.set(monday, ["08:00", "08:00"]);
  await fillForm(page);
  await page.getByLabel("Planowany dzień").fill("2030-01-05");
  await expect(
    page.getByRole("button", { name: /Skrytka.*09:30/ }),
  ).toBeVisible();
  const delivery = page.getByRole("region", { name: "Termin", exact: true });
  await expect(delivery).toContainText("05.01.2030");
  await expect(delivery).toContainText("07.01.2030, godz. 09:30");
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  await expect(delivery).toContainText("07.01.2030, godz. 09:30");
  expect(calendar.posts).toEqual([monday + "T09:30:00"]);
});

test("Awaria blokuje wysyłkę do udanej ponownej próby", async ({
  page,
  calendar,
}) => {
  await fillForm(page);
  calendar.offline = true;
  await page.getByLabel("Planowany dzień").fill(monday);
  await expect(page.getByText("Spróbuj ponownie")).toBeVisible();
  await expect(page.getByText("Wyślij zgłoszenie")).toBeDisabled();
  calendar.offline = false;
  await page.getByText("Spróbuj ponownie").click();
  await page.getByRole("button", { name: "08:00" }).click();
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(page.getByText("Zgłoszenie wysłane")).toBeVisible();
  expect(calendar.posts).toEqual([monday + "T08:00:00"]);
});

test("Konflikt 409 odświeża godziny bez powtarzania zapisu", async ({
  page,
  calendar,
}) => {
  await fillForm(page);
  const slot = page.getByRole("button", { name: "14:30" });
  await slot.click();
  calendar.days.set(friday, ["14:30"]);
  await page.getByText("Wyślij zgłoszenie").click();
  await expect(slot).toBeDisabled();
  await expect(page.getByText("Termin już zajęty")).toBeVisible();
  expect(calendar.posts).toEqual([friday + "T14:30:00"]);
});

test("Zmiana daty anuluje starszy odczyt i blokuje wysyłkę w trakcie", async ({
  page,
  calendar,
}) => {
  const gate = Promise.withResolvers<void>();
  calendar.days.set(monday, full);
  calendar.beforeRead = async (date) => {
    if (date === monday) await gate.promise;
  };
  await fillForm(page);
  await page.getByRole("button", { name: "08:00" }).click();
  const pending = page.waitForRequest((r) =>
    r.url().includes("date=" + monday),
  );
  const cancelled = page.waitForEvent("requestfailed", (r) =>
    r.url().includes("date=" + monday),
  );
  await page.getByLabel("Planowany dzień").fill(monday);
  await pending;
  try {
    await expect(page.getByText("Wyślij zgłoszenie")).toBeDisabled();
    await page.getByLabel("Planowany dzień").fill(friday);
    await cancelled;
  } finally {
    gate.resolve();
  }
  await expect(page.getByRole("button", { name: "08:00" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(calendar.posts).toHaveLength(0);
});
