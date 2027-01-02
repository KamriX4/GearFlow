# GearFlow – System CRM i zarządzania warsztatem samochodowym

## Testy rezerwacji

[Instrukcja, scenariusze i raporty](tests/README.md) · [GitHub Actions](https://github.com/KamriX4/GearFlow/actions/workflows/bookings.yml)

Playwright sprawdza formularz w Chromium z symulowanym API. xUnit sprawdza kontroler na SQLite w pamięci. Oba zestawy działają bez warsztatowej bazy SQL Server.

Kompleksowa aplikacja webowa wspomagająca obsługę zleceń serwisowych, ewidencję pojazdów i klientów, rezerwacje wizyt, kosztorysowanie napraw oraz komunikację z klientem.

## Prywatny link do rezerwacji

Po zapisie formularz otwiera `/status#<token>`. Przycisk **Kopiuj link** pojawia się przy pierwszym przejściu po wysłaniu zgłoszenia. Samo otwarcie statusu nie tworzy kolejnej wizyty.

Po potwierdzeniu terminu warsztat rejestruje faktyczne przyjęcie auta przez `POST /api/WorkOrders/from-booking/{bookingId}` z przebiegiem, np. `{"intakeMileage":120000}`. Ta operacja tworzy zlecenie powiązane z wizytą. Od tego momentu ten sam link pokazuje **Status naprawy** i czas przyjęcia z `WorkOrder.CreatedAt` w strefie Europe/Warsaw. Dotyczy to również wcześniej powiązanych zleceń.

Pracownik aktualizuje etap przez `PATCH /api/WorkOrders/{id}/status`, np. `{"status":"WaitingForParts"}`. Dostępne wartości to `Received`, `Diagnostics`, `AwaitingApproval`, `WaitingForParts`, `InProgress`, `QualityCheck`, `Ready`, `Completed`, `Rejected` i `Cancelled`. Obie operacje wymagają logowania z rolą Admin, Advisor lub Mechanic.

**Wysyłka linków przez SMS i e-mail jest wyłączona.** [BookingNotifications](workshop-backend/GearFlow.Api/Notifications/BookingNotifications.cs) zawiera szablony i wybór odbiorców. Docelowo trzeba podłączyć implementację `IBookingNotificationQueue` z obsługą obu kanałów w API oraz ustawić `BookingNotifications__PublicSiteUrl` na publiczny adres HTTPS frontendu, np. `https://serwis.example.org`. Sama konfiguracja adresu nie włącza wysyłki. Kody rejestracyjne korzystają z osobnej konfiguracji SMTP.

## Zlecenia, wiadomości i kosztorysy

Na potrzeby prezentacji użyj [gotowej wizyty w Playwright](tests/README.md#gotowa-wizyta-i-rozmowa-z-doradcą). Konta demonstracyjne istnieją tylko w symulacji. W rzeczywistym API potrzebne są migracje do `AccountSettings` włącznie i konto z rolą `Advisor` lub `Admin`. Uruchomienie migracji opisuje krok 3 konfiguracji backendu.

Po zalogowaniu doradca trafia do `/panel`. W **Rezerwacjach** widzi zgłoszenia klientów i gości. Może potwierdzić termin albo odrzucić zgłoszenie z uzasadnieniem. Po przyjeździe auta wybiera **Przyjmij pojazd**, podaje przebieg i tworzy zlecenie. Wtedy wizyta znika z kolejki i otwiera się zlecenie.

Każda publikacja kosztorysu utrwala ceny, ilości, stawki VAT, komentarz i numer wersji. Klient może podjąć decyzję raz, wyłącznie dla aktualnej wersji. Oczekująca wycena wstrzymuje ręczne zmiany etapu. Po decyzji doradca wybiera kolejny etap. Nowa wycena wymaga ponownego potwierdzenia.

**Ustawienia konta** w `/konto` i `/panel` pozwalają zmienić imię, nazwisko, telefon i zdjęcie. Zmiana hasła wymaga obecnego hasła i kodu z poczty. Przy zmianie adresu użytkownik podaje obecne hasło i dwa kody, kolejno z obecnej i nowej skrzynki. Kody korzystają z [ustawień SMTP rejestracji](workshop-backend/Registration.md). Po zmianie hasła lub adresu trzeba ponownie zalogować się na wszystkich urządzeniach.

Do rozmowy trafiają wiadomości wysłane w widoku zlecenia. Dotychczasowe wewnętrzne notatki pozostają oddzielne. Dzwonek pokazuje 100 ostatnich powiadomień. Licznik obejmuje wszystkie nieprzeczytane. Widok odświeża się po otwarciu, przy powrocie do karty i co 30 sekund. Otwarcie pozycji oznacza ją jako przeczytaną. Sam publiczny status rezerwacji nie zawiera numeru zlecenia, cen ani rozmowy.

### Przekazanie do ERP

Przycisk **Pobierz dane do ERP (JSON)** korzysta z `GET /api/Orders/{id}/export`. Eksport zawiera ostatnią zaakceptowaną wersję, o ile nie wysłano nowszej, kwoty netto, VAT i brutto w PLN oraz identyfikatory klienta, pojazdu i zlecenia. Pozycje robocizny i części są rozróżniane przez `Labor` i `Part`. Wartość netto pozycji oraz VAT od tej wartości są kolejno zaokrąglane do groszy. Suma brutto jest sumą kwot pozycji.

Przy przyszłej integracji z [ERPNext](https://docs.frappe.io/erpnext/integrating-erpnext-with-other-applications) powiąż klienta z kartoteką Customer, a części i usługi z kartotekami Item. Zapisuj powiązanie numeru zlecenia ze sprzedażą w ERP oraz przetworzone `externalId` dla każdej wersji. Powtórzenie importu tej samej wersji powinno zwrócić istniejący dokument. Nową zatwierdzoną wersję uzgodnij z poprzednim zamówieniem przed rozliczeniem. Obecna implementacja kończy się na eksporcie JSON. Nie przesyła danych do zewnętrznego systemu i nie wystawia dokumentów sprzedaży.

## Kolory interfejsu

[Wspólna paleta GearFlow](workshop-frontend/app/assets/css/main.css) obowiązuje na każdej podstronie i w panelu doradcy.

| Element | Klasa | Jasny | Ciemny |
| --- | --- | --- | --- |
| Tło strony | `bg-page` | `#F6F7F9` | `#1B1C1D` |
| Górne menu strony | `bg-default/80 backdrop-blur` | `#FFFFFF` przy 80% krycia | `#131314` przy 80% krycia |
| Stopka, karty, okna i edytowalne pola | `bg-default` | `#FFFFFF` | `#131314` |

Podczas przewijania górne menu rozmywa treść pod paskiem. Stopka pozostaje nieprzezroczysta. Oba elementy oddziela od strony cienka linia `border-default`. W nowych widokach korzystaj z tła układu strony i domyślnego wariantu `UCard`. W katalogu `tests/frontend` oba motywy sprawdzisz przez `pnpm exec playwright test -g "Spójne tło strony"`.

## Stack technologiczny
* **Backend:** ASP.NET Core Web API (.NET 10), Entity Framework Core (Code-First + Migracje), SQL Server, uwierzytelnianie JWT Bearer, hashowanie haseł BCrypt, Swagger / OpenAPI
* **Frontend:** Nuxt 4, Vue 3, TypeScript, Nuxt UI

## Wymagania wstępne
Przed uruchomieniem projektu upewnij się, że masz zainstalowane:
* [.NET 10 SDK](https://dotnet.microsoft.com/download)
* [Node.js](https://nodejs.org/) 24 i [pnpm](https://pnpm.io/) 12.18.0
* SQL Server (np. SQL Server Express, Developer lub LocalDB)
* Narzędzie `dotnet-ef` (jeśli nie jest zainstalowane: `dotnet tool install --global dotnet-ef`)

---

## Instrukcja uruchomienia

### 1. Konfiguracja i uruchomienie Backendu (.NET 10 API + Baza danych)

1. Przejdź do katalogu z projektem API:
   ```bash
   cd workshop-backend/GearFlow.Api
   ```

2. W tym samym katalogu utwórz plik `appsettings.Development.json` (na wzór `appsettings.json`) i uzupełnij lokalny ciąg połączenia z bazą danych oraz klucz JWT (minimum 32 znaki):
   ```json
   {
     "Logging": {
       "LogLevel": {
         "Default": "Information",
         "Microsoft.AspNetCore": "Warning"
       }
     },
     "ConnectionStrings": {
       "DefaultConnection": "Server=.;Database=GearFlowDb;Trusted_Connection=True;TrustServerCertificate=True;"
     },
     "Jwt": {
       "Key": "TwojTajnyKluczSzyfrujacyMinimum32Znaki!",
       "Issuer": "GearFlow.Api",
       "Audience": "GearFlow.Frontend"
     }
   }
   ```
   *(Jeśli korzystasz z nazwanej instancji SQL Server, zmień `Server=.` na np. `Server=.\SQLEXPRESS`).*

3. Zastosuj migracje Entity Framework Core, aby automatycznie utworzyć bazę danych `GearFlowDb` wraz ze wszystkimi tabelami i relacjami:
   ```bash
   dotnet ef database update
   ```

4. Uruchom serwer API:
   ```bash
   cd C:\GearFlow\workshop-backend\GearFlow.Api
   dotnet watch run --launch-profile http
   ```
   Po uruchomieniu dokumentacja API (Swagger UI) będzie dostępna pod adresem: `http://localhost:5073/swagger`.

---

### 2. Konfiguracja i uruchomienie Frontendu (Nuxt 4)

1. Otwórz nowe okno terminala i przejdź do katalogu aplikacji klienckiej:
   ```bash
   cd workshop-frontend
   ```

2. Zainstaluj zależności projektu:
   ```bash
   pnpm install --frozen-lockfile
   ```

3. Utwórz lokalny plik `.env` na podstawie szablonu `.env.example` i wskaż adres uruchomionego backendu:
   ```env
   NUXT_PUBLIC_SITE_URL=http://localhost:3000
   NUXT_PUBLIC_API_BASE=http://localhost:5073/api
   ```

4. Uruchom serwer deweloperski:
   ```bash
   cd C:\GearFlow\workshop-frontend
   pnpm run dev
   ```
   Aplikacja będzie dostępna w przeglądarce pod adresem: `http://localhost:3000`.
