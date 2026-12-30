# Rejestracja i potwierdzanie adresu e-mail

Nowe konta klientów powstają po potwierdzeniu sześciocyfrowego kodu. Istniejące konta logują się jak wcześniej. Mechanizm nie wymaga migracji SQL.

## Poczta

Ustaw zmienne środowiskowe procesu API przed jego uruchomieniem. Użyj danych serwera SMTP obsługującego STARTTLS. Hasło przechowuj poza repozytorium i logami.

| Zmienna | Znaczenie |
| --- | --- |
| `Smtp__Host` | Nazwa serwera SMTP |
| `Smtp__Port` | Port STARTTLS, domyślnie 587 |
| `Smtp__From` | Adres nadawcy dozwolony przez dostawcę |
| `Smtp__Username` | Login, jeśli serwer wymaga uwierzytelnienia |
| `Smtp__Password` | Hasło SMTP lub hasło aplikacji |

Po zmianie konfiguracji uruchom ponownie API. Bez konfiguracji lub po błędzie dostarczenia do SMTP API zwraca 503 i nie tworzy konta. Podczas testów w [Playwright](../tests/README.md) kod pojawia się w terminalu testowym.

## Przebieg

1. `POST /api/Auth/register` przyjmuje `firstName`, `lastName`, `phone`, `email`, `password` oraz `confirmPassword`. Techniczne pole `website` zostaw puste. Sukces zwraca 202 i `verificationId`. Kod trafia wyłącznie do skrzynki adresata.
2. `POST /api/Auth/register/confirm` przyjmuje `email`, `verificationId` i `code` jako tekst, aby zachować początkowe zera. Po poprawnym kodzie API tworzy klienta, a formularz loguje go automatycznie.
3. Kod wygasa po 10 minutach lub pięciu błędnych próbach. Ponowna wysyłka jest dostępna po minucie i zastępuje poprzedni kod. Przy zamknięciu formularza zacznij rejestrację od początku.

Limity na adres IP w oknie 10 minut wynoszą 5 zgłoszeń i 20 prób potwierdzenia. Za serwerem proxy skonfiguruj rozpoznawanie źródłowego adresu IP tylko dla zaufanych proxy. Bez tego klienci mogą współdzielić limit.

Kody i limity są lokalne dla procesu API. Restart unieważnia kody. Przy wielu instancjach potrzebny będzie współdzielony magazyn i wspólne limity.
