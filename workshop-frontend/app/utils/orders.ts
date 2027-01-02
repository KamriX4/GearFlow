export function visitPath(token: string | null, orderId: number | null) {
  return token ? statusPath(token) : '/zlecenia/' + orderId
}

export interface EstimateLine {
  type: 'Part' | 'Labor'
  name: string
  quantity: number
  unitPriceNet: number
  vatRate: number
}
export interface Estimate {
  version: number
  status: 'Pending' | 'Accepted' | 'Declined' | 'Superseded'
  note: string | null
  publishedAt: string
  decidedAt: string | null
  currency: 'PLN'
  lines: (EstimateLine & { net: number, vat: number, gross: number })[]
  net: number
  vat: number
  gross: number
}
export interface OrderRow {
  id: number
  orderNumber: string
  brand: string
  model: string
  licensePlate: string
  status: string
  hasClient: boolean
}
export interface OrderDetails extends OrderRow {
  receivedAt: string
  intakeMileage: number
  clientFaultDescription: string | null
  mechanicDiagnosis: string | null
  workSummary: string | null
  estimates: Estimate[]
  messages: { id: number, kind: 'Advisor' | 'Client', text: string, createdAt: string }[]
}
export interface InboxItem {
  id: number
  kind: 'Status' | 'Booking' | 'Estimate' | 'Advisor' | 'Report'
  text: string
  createdAt: string
  read: boolean
  orderId: number | null
  orderNumber: string | null
  trackingToken: string | null
}
export interface OrderInbox {
  role: 'Client' | 'Advisor' | 'Guest'
  items?: InboxItem[]
  unread?: number
}

export const estimateLabels = {
  Pending: 'Do akceptacji',
  Accepted: 'Zaakceptowany',
  Declined: 'Odrzucony',
  Superseded: 'Zastąpiony'
}
export function money(value: number) {
  return value.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN' })
}
