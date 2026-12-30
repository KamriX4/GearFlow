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
