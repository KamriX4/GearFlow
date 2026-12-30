export interface ClientVehicle {
  id: number
  brand: string
  model: string
  year: number | null
  fuelType: string | null
  transmissionType: string | null
  licensePlate: string
  vin: string | null
}

export interface ClientProfile {
  firstName: string
  lastName: string
  email: string
  phone: string
  vehicles: ClientVehicle[]
}

export function useClientApi() {
  return $fetch.create({
    baseURL: useRuntimeConfig().public.apiBase,
    credentials: 'include',
    headers: { 'X-GearFlow': 'web' },
    retry: 0,
    timeout: 10000
  })
}
