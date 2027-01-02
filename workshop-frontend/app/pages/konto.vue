<script setup lang="ts">
import { NuxtLink } from '#components'

useSeoMeta({ title: 'Strefa Klienta', robots: 'noindex, nofollow' })
interface ClientHistory {
  bookings: Array<
    Pick<BookingStatus, 'status' | 'preferredDate'> & {
      trackingToken: string
      createdAt: string
      brand: string
      model: string
    }
  >
  orders: Array<{
    id: number
    trackingToken: string | null
    orderNumber: string
    status: string
    brand: string
    model: string
    createdAt: string
  }>
}
const api = useClientApi()
const profile = ref<ClientProfile>()
const history = ref<ClientHistory>()
const visits = computed(() => {
  if (!history.value) return []
  const { bookings, orders } = history.value
  const received = new Set(orders.map(order => order.trackingToken))
  const reservations = bookings
    .filter(booking => !received.has(booking.trackingToken))
    .map(booking => ({
      ...booking,
      path: statusPath(booking.trackingToken),
      orderNumber: null,
      state: bookingStates[booking.status],
      date: visitTime(booking.preferredDate)
    }))
  const repairs = orders.map(order => ({
    ...order,
    path: visitPath(order.trackingToken, order.id),
    state: repairState(order.status),
    date: intakeTime(order.createdAt)
  }))
  return [...reservations, ...repairs].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
})
const cardClass = 'border-default bg-default flex min-w-0 flex-col items-start gap-3 rounded-xl border p-5 transition hover:shadow-sm lg:min-h-46'
const cardsGrid = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-4'
const errorMessage = ref('')
const toast = useToast()

function vehicleSaved(vehicle: ClientVehicle) {
  const vehicles = profile.value?.vehicles
  if (!vehicles) return
  const index = vehicles.findIndex(car => car.id === vehicle.id)
  if (index === -1) vehicles.unshift(vehicle)
  else vehicles[index] = vehicle
  toast.add({
    title: index === -1 ? `Dodano pojazd ${vehicle.brand} ${vehicle.model}` : 'Zapisano dane pojazdu',
    color: 'success'
  })
}

async function load() {
  errorMessage.value = ''
  try {
    profile.value = await api<ClientProfile>('/Client')
    history.value = await api<ClientHistory>('/Client/history')
  } catch (error) {
    if ((error as { status?: number }).status === 401) {
      await navigateTo('/logowanie', { replace: true })
      return
    }
    errorMessage.value = 'Nie udało się pobrać danych konta.'
  }
}

async function logout() {
  try {
    await api('/Auth/logout', { method: 'POST' })
    profile.value = undefined
    history.value = undefined
    await navigateTo('/', { replace: true })
  } catch {
    errorMessage.value = 'Nie udało się wylogować. Spróbuj ponownie.'
  }
}
onMounted(load)
</script>

<template>
  <div class="site-width space-y-8 py-8">
    <UAlert v-if="errorMessage" :title="errorMessage" color="error">
      <template #actions>
        <UButton variant="outline" @click="load">Odśwież</UButton>
      </template>
    </UAlert>
    <p v-else-if="!profile" role="status">Wczytuję konto…</p>
    <template v-if="profile">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-primary mb-1 text-sm font-semibold">Strefa Klienta</p>
          <h1 class="text-3xl font-bold tracking-tight wrap-anywhere">
            {{ profile.firstName }} {{ profile.lastName }}
          </h1>
          <p class="text-muted mt-1 text-sm wrap-anywhere">
            {{ profile.email }} · {{ profile.phone }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <AccountSettings @saved="load" />
          <UButton color="neutral" variant="outline" icon="i-lucide-log-out" class="client-action" @click="logout">
            Wyloguj się
          </UButton>
        </div>
      </div>
      <div class="grid items-start gap-8 lg:grid-cols-2">
        <section class="min-w-0">
          <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-xl font-bold">Moje pojazdy</h2>
            <div class="flex flex-wrap gap-2">
              <VehicleModal @saved="vehicleSaved" />
              <UButton to="/rezerwacja" icon="i-lucide-calendar-plus">{{
                profile.vehicles.length
                  ? 'Umów inny pojazd'
                  : 'Umów pierwszą wizytę'
              }}</UButton>
            </div>
          </div>
          <div
            v-if="profile.vehicles.length"
            :class="cardsGrid"
          >
            <VehicleModal
              v-for="car in profile.vehicles"
              :key="car.id"
              :car="car"
              @refreshed="Object.assign(car, $event)"
              @saved="vehicleSaved"
            >
              <button type="button" :class="cardClass" class="hover:border-primary cursor-pointer text-left">
                <UIcon name="i-lucide-car-front" class="text-primary size-7" />
                <span class="max-w-full">
                  <span class="block font-bold wrap-anywhere">{{ car.brand }} {{ car.model }}</span>
                  <span class="text-muted mt-1 block text-sm wrap-anywhere">
                    {{
                      [car.licensePlate !== 'BRAK' && car.licensePlate, car.year, car.fuelType]
                        .filter(Boolean)
                        .join(' · ')
                    }}
                  </span>
                </span>
                <span class="text-primary mt-auto flex items-center gap-2 text-sm font-semibold">
                  Szczegóły pojazdu <UIcon name="i-lucide-arrow-right" />
                </span>
              </button>
            </VehicleModal>
          </div>
          <p v-else class="text-muted text-sm">
            Dodaj pojazd teraz lub umów wizytę. Przy rezerwacji nowego auta
            zapiszemy je na Twoim koncie automatycznie.
          </p>
        </section>
        <section v-if="history" aria-labelledby="visits-heading" class="min-w-0">
          <h2 id="visits-heading" class="mb-4 flex min-h-8 items-center text-xl font-bold">Moje wizyty</h2>
          <div v-if="visits.length" :class="cardsGrid">
            <NuxtLink
              v-for="item in visits"
              :key="item.orderNumber ?? item.trackingToken"
              :to="item.path"
              :class="cardClass"
              class="hover:border-primary"
            >
              <UBadge
                variant="subtle"
                :color="item.state.color"
                :icon="item.state.icon"
                class="max-w-full whitespace-normal"
              >
                {{ item.state.label }}
              </UBadge>
              <div class="max-w-full space-y-1">
                <h3 class="font-bold wrap-anywhere">{{ item.brand }} {{ item.model }}</h3>
                <p class="text-muted text-sm">
                  {{ item.orderNumber ? 'Przyjęcie' : 'Termin' }} · {{ item.date }}
                </p>
                <p v-if="item.orderNumber" class="text-muted text-sm wrap-anywhere">
                  Zlecenie {{ item.orderNumber }}
                </p>
              </div>
              <span
                class="text-primary mt-auto flex items-center gap-2 text-sm font-semibold"
              >
                Zobacz szczegóły <UIcon name="i-lucide-arrow-right" />
              </span>
            </NuxtLink>
          </div>
          <p v-else class="text-muted text-sm">
            Tu pojawią się Twoje rezerwacje i naprawy.
          </p>
        </section>
      </div>
    </template>
  </div>
</template>
