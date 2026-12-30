import { test, expect, fillForm, friday, monday, full } from "../booking";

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
    await page.getByText("Potwierdź rezerwację").click();
    await expect(page.getByText("Zgłoszenie przyjęte!")).toBeVisible();
    const n = index + 1;
    expect(calendar.posts).toHaveLength(n);
    expect(calendar.posts[index]).toBe(friday + "T" + time + ":00");
    await page.getByRole("link", { name: "Wróć na stronę główną" }).click();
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
  await expect(page.getByText("Potwierdź rezerwację")).toBeDisabled();
});

test("Skrytka w piątek pozwala wrócić z pełnego poniedziałku", async ({
  page,
  calendar,
}) => {
  calendar.days.set(monday, full);
  await fillForm(page);
  await expect(page.getByLabel("Planowany dzień")).toHaveValue(friday);
  const locker = page.getByRole("button", { name: /Zostawię auto/ });
  const submit = page.getByText("Potwierdź rezerwację");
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
  await expect(page.getByText("Zgłoszenie przyjęte!")).toBeVisible();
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
  await page.getByText("Potwierdź rezerwację").click();
  await expect(page.getByText("Zgłoszenie przyjęte!")).toBeVisible();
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
  await expect(page.getByText("Potwierdź rezerwację")).toBeDisabled();
  calendar.offline = false;
  await page.getByText("Spróbuj ponownie").click();
  await page.getByRole("button", { name: "08:00" }).click();
  await page.getByText("Potwierdź rezerwację").click();
  await expect(page.getByText("Zgłoszenie przyjęte!")).toBeVisible();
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
  await page.getByText("Potwierdź rezerwację").click();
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
    await expect(page.getByText("Potwierdź rezerwację")).toBeDisabled();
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
