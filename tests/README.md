# Testy rezerwacji GearFlow

[Scenariusze w Chromium](frontend/specs/booking.spec.ts) · [Testy kontrolera](backend/BookingTests.cs) · [Wyniki w GitHub Actions](https://github.com/KamriX4/GearFlow/actions/workflows/bookings.yml)

## Uruchomienie z katalogu głównego

Potrzebne są Node.js 24, pnpm 12.18.0 oraz .NET SDK 10. W PowerShell można używać pnpm.cmd, jeśli system blokuje skrypty ps1.

```powershell
cd workshop-frontend
pnpm install --frozen-lockfile
cd ../tests/frontend
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm test
pnpm run report
```

Playwright korzysta z Nuxt na localhost:3000 lub uruchamia go sam. Port powinien być wolny albo zajęty przez ten projekt. Backend, klucz JWT i SQL Server nie są wymagane. W Linuxie zainstaluj Chromium poleceniem `pnpm exec playwright install --with-deps chromium`.

## Testowanie ręczne i nagrywanie

W katalogu `tests/frontend` uruchom jedno z poleceń.

| Polecenie            | Zastosowanie                                                        |
| -------------------- | ------------------------------------------------------------------- |
| `pnpm run ui`        | Uruchamianie wybranych scenariuszy i analiza kolejnych kroków       |
| `pnpm test --headed` | Obserwacja całego przebiegu w Chromium                              |
| `pnpm run record`    | Otwiera formularz z symulowanym API i zatrzymuje test w Inspectorze |
| `pnpm run report`    | Ostatni lokalny raport HTML                                         |

Formularz otworzy się automatycznie z dziewięcioma kategoriami i dopasuje się do rozmiaru okna Chromium. W Inspectorze włącz **Record**, wykonaj kroki w otwartym oknie i dodaj sprawdzenia widoczności lub wartości. Po wysłaniu zgłoszenia pojawi się strona statusu. Kliknij **Umów wizytę** w nagłówku, zarezerwuj 08:00 drugi raz i po kolejnym otwarciu formularza sprawdź, czy ta godzina jest nieaktywna. Zakończ przez **Resume**. Nowa sesja zaczyna z pustym kalendarzem.

### Testowanie kont i decyzji warsztatu

1. W Chromium uruchomionym przez `pnpm run record` wybierz **Strefa Klienta → Załóż konto**. Użyj fikcyjnych danych, wpisz dwukrotnie hasło testowe i kliknij **Wyślij kod**. Sześć cyfr pojawi się w terminalu z `pnpm run record` w wierszu „Testowa skrzynka GearFlow”. Wpisz je w formularzu i wybierz **Potwierdź i utwórz konto**. Playwright nie wysyła wiadomości przez SMTP. Prawdziwy backend wymaga [konfiguracji poczty](../workshop-backend/Registration.md).
2. Na stronie konta w sekcji **Moje pojazdy** kliknij **Dodaj pojazd**. Po wpisaniu danych wybierz **Zapisz pojazd**. Ten sam formularz działa poza Playwrightem. Możesz też zapisać nowe auto automatycznie przy rezerwacji.
3. Kliknij kartę auta, wybierz usługi i termin, a następnie wyślij zgłoszenie. Po przekierowaniu na stronę statusu wybierz **Kopiuj link**. Po ponownym otwarciu tego adresu w tym samym Chromium zobaczysz status i szczegóły bez komunikatu o wysłaniu.
4. Na stronie statusu kliknij **Symulacja → Potwierdź wizytę** lub wpisz powód i kliknij **Odrzuć**. Odrzucenie zwalnia miejsce. Wróć do panelu, by sprawdzić historię. Potwierdzenie wizyty nie zakłada zlecenia serwisowego.
5. Po potwierdzeniu wizyty wybierz **Symulacja → Przyjmij pojazd**. Ten sam link pokaże **Status naprawy**. W oknie **Symulacja** wybierz etap i kliknij **Zmień status naprawy**. Czas przyjęcia jest pobierany z zegara symulacji tylko przy przyjęciu pojazdu.
6. Wyloguj się i załóż drugie konto lub zaloguj się ponownie. Konta mają osobne pojazdy i rezerwacje, a kalendarz warsztatu jest wspólny. Odświeżenie strony zachowuje dane. **Resume** kończy sesję i usuwa jej dane z pamięci.

Do ręcznego sprawdzania funkcji nie trzeba włączać **Record**. Podczas nagrywania wpisane dane mogą trafić do wygenerowanego kodu.

Nagranie daje szkic. Wklej potrzebne kroki do nowego pliku `specs/*.spec.ts` i użyj poniższego importu. Jeśli scenariusz korzysta z przycisku **Symulacja**, dodaj po imporcie `test.use({ controls: true });`. Zachowaj asercje dotyczące wyniku. Nie kopiuj importu z wygenerowanego szablonu Playwright, ponieważ pominiesz symulację API.

```ts
import { test, expect } from "../booking";

test("Piątek ma pięć wolnych miejsc", async ({ page }) => {
  await expect(page.getByText("Wolne miejsca: 5")).toBeVisible();
});
```

**Uwaga** Zwykła karta przeglądarki i samodzielny `playwright codegen` nie mają tej izolacji. Do prób używaj wyłącznie fikcyjnych danych. Ślady błędów mogą zawierać treści formularza.

## Co sprawdzamy

| Warstwa       | Przypadek                                     | Oczekiwany wynik                                                 |
| ------------- | --------------------------------------------- | ---------------------------------------------------------------- |
| Chromium i C# | 08:00, 14:30, cały dzień                      | Limity odpowiednio 2, 1 i 5. Następny dzień pozostaje niezależny |
| Chromium      | Piątek ze skrytką i pełny poniedziałek        | Można wyłączyć skrytkę i wrócić do piątku                        |
| Chromium      | Sobota i pełna 08:00 w poniedziałek           | Zgłoszenie dotyczy poniedziałku o 09:30                          |
| Chromium      | Awaria dostępności                            | Blokada wysyłki i możliwość ponowienia odczytu                   |
| Chromium      | Konflikt 409                                  | Aktualizacja dostępności bez powtórzenia POST                    |
| Chromium      | Zmiana daty podczas pobierania                | Anulowanie poprzedniego odczytu i wyczyszczenie godziny          |
| C#            | Anulowanie rezerwacji                         | Zwolnienie godziny                                               |
| C#            | Powiadomienia po zapisie                      | Ten sam link w SMS-ie i e-mailu w kolejce testowej, bez wysyłki    |
| C#            | Bezpośrednie przyjęcie w sobotę lub niedzielę | Odrzucenie bez zapisu pojazdu ani wizyty                         |

[Fixture Playwright](frontend/booking.ts) ustawia zegar na czwartek 3 stycznia 2030. Pierwszą datą jest piątek 4 stycznia. W lokalnym Nuxt nagłówek `x-booking-client-only` pomija serwerowy odczyt godzin. Playwright przechwytuje zapytanie po stronie klienta. Kalendarz istnieje w pamięci tylko w obrębie testu. Przechwytujemy kategorie, dostępność i zapis. Pozostałe żądania poza odczytami lokalnego frontendu są blokowane.

## Backend i pokrycie

Z katalogu głównego uruchom

```powershell
dotnet test tests/backend -c Release --collect:"XPlat Code Coverage" --logger "trx;LogFileName=backend.trx"
```

xUnit wywołuje metody kontrolera na nowej bazie SQLite w pamięci. Zamknięcie połączenia usuwa dane. Testy omijają serwer HTTP, autoryzację i walidację MVC. Osobny test na tymczasowym SQL Serverze przyda się do migracji, tłumaczenia zapytań i równoczesnych zapisów. Symulacja 409 sprawdza reakcję interfejsu na konflikt, nie gwarantuje atomowości dwóch zapisów.

## Raporty

Workflow **Testy rezerwacji** uruchamia oba zestawy przy push i pull request. Wybierz przebieg, następnie **Artifacts**. Raporty są przechowywane przez 14 dni. Po rozpakowaniu raportu HTML otwórz index.html. W razie błędu dostępny jest zrzut ekranu i ślad Playwright.

- `frontend/playwright-report/index.html` zawiera kroki i wyniki scenariuszy.
- `backend/TestResults/backend.trx` zawiera wyniki xUnit.
- `backend/TestResults/*/coverage.cobertura.xml` pokazuje pokrycie kodu C# przez Coverlet. Liczba zaliczonych scenariuszy nie jest miarą pokrycia linii frontendu.

## Źródła

[Przechwytywanie API](https://playwright.dev/docs/mock) · [Nagrywanie](https://playwright.dev/docs/codegen) · [Raporty](https://playwright.dev/docs/test-reporters) · [Strategie testowania EF Core](https://learn.microsoft.com/en-us/ef/core/testing/choosing-a-testing-strategy)
