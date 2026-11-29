export interface ServiceCategory {
  id: number // numeryczne Id z bazy danych
  slug: string
  title: string // Name z bazy danych
  description?: string | null
  icon: string
  side: 'left' | 'right'
  x: number // % od lewej (używane na desktopie)
  y: number // % od góry (używane na desktopie)
  issues: string[]
  showOnHero: boolean
}

export type ServiceCategoryUiMeta = Omit<
  ServiceCategory,
  'id' | 'slug' | 'title' | 'description'
>

export const serviceCategoriesMeta: Record<string, ServiceCategoryUiMeta> = {
  'serwis-olejowy': {
    icon: 'i-lucide-droplet',
    side: 'left',
    x: 14,
    y: 47,
    showOnHero: true,
    issues: [
      'Wymiana oleju silnikowego oraz filtrów (oleju, powietrza, kabinowego)',
      'Wymiana filtra paliwa i płynu chłodniczego',
      'Kasowanie inspekcji serwisowej'
    ]
  },
  'silnik-i-osprzet': {
    icon: 'i-mdi-engine-outline',
    side: 'left',
    x: 19,
    y: 40,
    showOnHero: true,
    issues: [
      'Nierówna praca, falowanie obrotów lub spadek mocy',
      'Zwiększony pobór oleju lub widoczne wycieki',
      'Problemy z układem dolotowym, turbo lub wtryskiem'
    ]
  },
  'uklad-hamulcowy': {
    icon: 'i-mdi-car-brake-alert',
    side: 'right',
    x: 74,
    y: 72,
    showOnHero: true,
    issues: [
      'Piski, tarcie lub drgania kierownicy podczas hamowania',
      'Wymiana tarcz, klocków oraz szczęk hamulcowych',
      'Regeneracja zacisków i wymiana płynu hamulcowego'
    ]
  },
  'rozrzad-i-naped': {
    icon: 'i-mdi-cogs',
    side: 'left',
    x: 27,
    y: 56,
    showOnHero: true,
    issues: [
      'Wymiana paska lub łańcucha rozrządu z pompą wody',
      'Ślizganie się sprzęgła lub hałas koła dwumasowego',
      'Wymiana oleju w skrzyni biegów i półosi napędowych'
    ]
  },
  diagnostyka: {
    icon: 'i-lucide-scan-search',
    side: 'right',
    x: 81,
    y: 22,
    showOnHero: true,
    issues: [
      'Kompleksowe sprawdzenie auta przed lub po zakupie',
      'Podpięcie komputera diagnostycznego i analiza parametrów',
      'Weryfikacja usterki i przygotowanie kosztorysu naprawy'
    ]
  },
  elektronika: {
    icon: 'i-mdi-car-battery',
    side: 'right',
    x: 91,
    y: 41,
    showOnHero: true,
    issues: [
      'Błędy na desce rozdzielczej (Check Engine, ABS, Airbag)',
      'Problemy z akumulatorem, alternatorem lub rozrusznikiem',
      'Usterki czujników, wiązek elektrycznych i oświetlenia'
    ]
  },
  'zawieszenie-i-uklad-kierowniczy': {
    icon: 'i-tabler:car-suspension',
    side: 'right',
    x: 77,
    y: 51,
    showOnHero: true,
    issues: [
      'Stuki na nierównościach, ściąganie auta lub luzy',
      'Wymiana wahaczy, amortyzatorów, sprężyn i drążków',
      'Ustawienie geometrii oraz zbieżności kół'
    ]
  },
  klimatyzacja: {
    icon: 'i-lucide-snowflake',
    side: 'left',
    x: 30,
    y: 42,
    showOnHero: true,
    issues: [
      'Przegląd układu, uzupełnienie czynnika i odgrzybianie',
      'Brak chłodzenia lub nieprzyjemny zapach z nawiewów',
      'Diagnostyka szczelności i naprawa sprężarki'
    ]
  },
  inne: {
    icon: 'i-lucide-help-circle',
    side: 'right',
    x: 50,
    y: 50,
    showOnHero: false,
    issues: []
  }
}

export const defaultCategoryMeta: ServiceCategoryUiMeta = {
  icon: 'i-lucide-wrench',
  side: 'right',
  x: 50,
  y: 50,
  showOnHero: false,
  issues: []
}
