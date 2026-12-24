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

| Polecenie | Zastosowanie |
| --- | --- |
| `pnpm run ui` | Uruchamianie wybranych scenariuszy i analiza kolejnych kroków |
| `pnpm test --headed` | Obserwacja całego przebiegu w Chromium |
| `pnpm run record` | Otwiera formularz z symulowanym API i zatrzymuje test w Inspectorze |
| `pnpm run report` | Ostatni lokalny raport HTML |

W Inspectorze włącz **Record**, wykonaj kroki w otwartym oknie i dodaj sprawdzenia widoczności lub wartości. Po potwierdzeniu wizyty odśwież formularz. Zarezerwuj 08:00 drugi raz i po ponownym odświeżeniu sprawdź, czy przycisk jest nieaktywny. Zakończ przez **Resume**. Nowa sesja zaczyna z pustym kalendarzem.

Nagranie daje szkic. Wklej potrzebne kroki do nowego pliku `specs/*.spec.ts` i użyj poniższego importu. Zachowaj asercje dotyczące wyniku. Nie kopiuj importu z wygenerowanego szablonu Playwright, ponieważ pominiesz symulację API.

```ts
import { test, expect } from '../booking'

test('Piątek ma pięć wolnych miejsc', async ({ page }) => {
  await expect(page.getByText('Wolne miejsca: 5')).toBeVisible()
})
```

**Uwaga** Zwykła karta przeglądarki i samodzielny `playwright codegen` nie mają tej izolacji. Do prób używaj wyłącznie fikcyjnych danych. Ślady błędów mogą zawierać treści formularza.

## Co sprawdzamy

| Warstwa | Przypadek | Oczekiwany wynik |
| --- | --- | --- |
| Chromium i C# | 08:00, 14:30, cały dzień | Limity odpowiednio 2, 1 i 5. Następny dzień pozostaje niezależny |
| Chromium | Piątek ze skrytką i pełny poniedziałek | Można wyłączyć skrytkę i wrócić do piątku |
| Chromium | Sobota i pełna 08:00 w poniedziałek | Zgłoszenie dotyczy poniedziałku o 09:30 |
| Chromium | Awaria dostępności | Blokada wysyłki i możliwość ponowienia odczytu |
| Chromium | Konflikt 409 | Aktualizacja dostępności bez powtórzenia POST |
| Chromium | Zmiana daty podczas pobierania | Anulowanie poprzedniego odczytu i wyczyszczenie godziny |
| C# | Anulowanie rezerwacji | Zwolnienie godziny |
| C# | Bezpośrednie przyjęcie w sobotę lub niedzielę | Odrzucenie bez zapisu pojazdu ani wizyty |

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
