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

export interface BookingStatus {
  status: keyof typeof bookingStates
  preferredDate: string
  rejectionReason: string | null
}

export function statusPath(token: string) {
  return '/status#' + token
}

export function visitTime(value: string) {
  // Termin jest zapisywany jako lokalna godzina warsztatu.
  return (
    value.slice(0, 10).split('-').reverse().join('.') +
    ', godz. ' +
    value.slice(11, 16)
  )
}
