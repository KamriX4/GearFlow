export const bookingStates = {
  Pending: {
    label: 'Oczekuje na decyzję',
    icon: 'i-lucide-clock',
    color: 'warning'
  },
  Confirmed: {
    label: 'Rezerwacja potwierdzona',
    icon: 'i-lucide-calendar-check',
    color: 'success'
  },
  Rejected: {
    label: 'Rezerwacja odrzucona',
    icon: 'i-lucide-calendar-x',
    color: 'error'
  },
  Cancelled: {
    label: 'Rezerwacja anulowana',
    icon: 'i-lucide-calendar-off',
    color: 'neutral'
  }
} as const

export const repairStates = {
  EstimateAccepted: { label: 'Kosztorys zaakceptowany', icon: 'i-lucide-file-check', color: 'success' },
  EstimateDeclined: { label: 'Kosztorys odrzucony', icon: 'i-lucide-file-x', color: 'error' },
  Received: { label: 'Pojazd został przyjęty', icon: 'i-lucide-car', color: 'success' },
  Diagnostics: { label: 'Diagnostyka w toku', icon: 'i-lucide-search', color: 'info' },
  AwaitingApproval: { label: 'Oczekiwanie na akceptację kosztorysu', icon: 'i-lucide-file-clock', color: 'warning' },
  WaitingForParts: { label: 'Oczekiwanie na części', icon: 'i-lucide-package', color: 'warning' },
  InProgress: { label: 'Naprawa w toku', icon: 'i-lucide-wrench', color: 'info' },
  QualityCheck: { label: 'Kontrola jakości', icon: 'i-lucide-clipboard-check', color: 'info' },
  Ready: { label: 'Pojazd gotowy do odbioru', icon: 'i-lucide-circle-check', color: 'success' },
  Completed: { label: 'Zlecenie zakończone', icon: 'i-lucide-check-check', color: 'success' },
  Rejected: { label: 'Naprawa odrzucona', icon: 'i-lucide-circle-x', color: 'error' },
  Cancelled: { label: 'Naprawa anulowana', icon: 'i-lucide-ban', color: 'neutral' }
} as const

export function repairState(status: string) {
  return Object.hasOwn(repairStates, status)
    ? repairStates[status as keyof typeof repairStates]
    : { label: 'Sprawdź etap naprawy w warsztacie', icon: 'i-lucide-info', color: 'neutral' } as const
}

export interface BookingStatus {
  status: keyof typeof bookingStates
  preferredDate: string
  rejectionReason: string | null
  repair?: { status: string, receivedAt: string }
}

export interface BookingDetails {
  orderId?: number | null
  orderNumber?: string | null
  vehicle: Omit<ClientVehicle, 'id'>
  services: string[]
  faultDescription: string
  name: string | null
  contactPhone: string
  email: string | null
}

export function splitBookingDescription(value: string) {
  const note = value.match(
    /^\[Skrytka na kluczyki – zostawienie auta: (\d{4}-\d{2}-\d{2}), przyjęcie na serwis: \d{4}-\d{2}-\d{2} o \d{2}:\d{2}\]\r?\n/
  )
  return {
    lockerDate: note?.[1],
    description: note ? value.slice(note[0].length) : value
  }
}

export function statusPath(token: string) {
  return '/status#' + token
}

export function bookingDate(value: string) {
  return value.slice(0, 10).split('-').reverse().join('.')
}

export function visitTime(value: string) {
  // Termin jest zapisywany jako lokalna godzina warsztatu.
  return bookingDate(value) + ', godz. ' + value.slice(11, 16)
}

export function intakeTime(value: string) {
  const date = new Date(value)
  const timeZone = 'Europe/Warsaw'
  const day = date.toLocaleDateString('pl-PL', {
    timeZone, day: '2-digit', month: '2-digit', year: 'numeric'
  })
  const time = date.toLocaleTimeString('pl-PL', { timeZone, timeStyle: 'short' })
  return day + ', godz. ' + time
}
