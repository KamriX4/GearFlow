<script setup lang="ts">
useSeoMeta({ title: 'Strefa Klienta', robots: 'noindex, nofollow' })
interface ClientHistory {
  bookings: Array<
    Pick<BookingStatus, 'status' | 'preferredDate'> & {
      trackingToken: string
      brand: string
      model: string
    }
  >
  orders: Array<{
    orderNumber: string
    status: string
    brand: string
    model: string
    createdAt: string
  }>
}
const orderStates: Record<string, string> = {
  Received: 'Przyjęte',
  InProgress: 'W realizacji',
  Completed: 'Zakończone',
  Ready: 'Do odbioru',
  Cancelled: 'Anulowane'
}
const api = useClientApi()
const profile = ref<ClientProfile>()
const history = ref<ClientHistory>()
const errorMessage = ref('')
const toast = useToast()

function vehicleSaved(vehicle: ClientVehicle) {
  profile.value?.vehicles.unshift(vehicle)
  toast.add({
    title: `Dodano pojazd ${vehicle.brand} ${vehicle.model}`,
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
  <div class="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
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
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-log-out"
          @click="logout"
          >Wyloguj się</UButton
        >
      </div>
      <section>
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-xl font-bold">Moje pojazdy</h2>
          <div class="flex flex-wrap gap-2">
            <AddVehicleModal @saved="vehicleSaved" />
            <UButton to="/rezerwacja" icon="i-lucide-calendar-plus">{{
              profile.vehicles.length
                ? 'Umów inne auto'
                : 'Umów pierwszą wizytę'
            }}</UButton>
          </div>
        </div>
        <div
          v-if="profile.vehicles.length"
          class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <NuxtLink
            v-for="car in profile.vehicles"
            :key="car.id"
            :to="{ path: '/rezerwacja', query: { pojazd: car.id } }"
            class="border-default bg-elevated/50 hover:border-primary flex flex-col items-start gap-3 rounded-xl border p-5 transition"
          >
            <UIcon name="i-lucide-car-front" class="text-primary size-7" />
            <div>
              <h3 class="font-bold wrap-anywhere">
                {{ car.brand }} {{ car.model }}
              </h3>
              <p class="text-muted mt-1 text-sm">
                {{
                  [
                    car.licensePlate !== 'BRAK' && car.licensePlate,
                    car.year,
                    car.fuelType
                  ]
                    .filter(Boolean)
                    .join(' · ')
                }}
              </p>
            </div>
            <span
              class="text-primary mt-auto flex items-center gap-2 text-sm font-semibold"
              >Umów wizytę <UIcon name="i-lucide-arrow-right"
            /></span>
          </NuxtLink>
        </div>
        <p v-else class="text-muted text-sm">
          Dodaj pojazd teraz lub umów wizytę. Przy rezerwacji nowego auta
          zapiszemy je na Twoim koncie automatycznie.
        </p>
      </section>
      <div v-if="history" class="grid items-start gap-6 md:grid-cols-2">
        <section>
          <h2 class="mb-4 text-xl font-bold">Rezerwacje</h2>
          <div
            v-if="history.bookings.length"
            class="divide-default border-default divide-y rounded-xl border"
          >
            <NuxtLink
              v-for="item in history.bookings"
              :key="item.trackingToken"
              :to="statusPath(item.trackingToken)"
              class="hover:bg-elevated flex items-center justify-between gap-2 p-4"
            >
              <div>
                <UBadge
                  variant="subtle"
                  :color="bookingStates[item.status].color"
                  >{{ bookingStates[item.status].label }}</UBadge
                >
                <p class="mt-2 font-semibold wrap-anywhere">
                  {{ item.brand }} {{ item.model }}
                </p>
                <p class="text-muted text-sm">
                  {{ visitTime(item.preferredDate) }}
                </p>
              </div>
              <UIcon name="i-lucide-chevron-right" class="shrink-0" />
            </NuxtLink>
          </div>
          <p v-else class="text-muted text-sm">
            Nie masz jeszcze rezerwacji na tym koncie.
          </p>
        </section>
        <section>
          <h2 class="mb-4 text-xl font-bold">Zlecenia serwisowe</h2>
          <ul
            v-if="history.orders.length"
            class="divide-default border-default divide-y rounded-xl border"
          >
            <li
              v-for="order in history.orders"
              :key="order.orderNumber"
              class="p-4"
            >
              <UBadge color="neutral" variant="subtle">{{
                orderStates[order.status] ?? order.status
              }}</UBadge>
              <p class="mt-2 font-semibold wrap-anywhere">
                {{ order.brand }} {{ order.model }}
              </p>
              <p class="text-muted text-sm">
                {{ order.orderNumber }} ·
                {{ new Date(order.createdAt).toLocaleDateString('pl-PL') }}
              </p>
            </li>
          </ul>
          <p v-else class="text-muted text-sm">
            Zlecenia pojawią się po przyjęciu auta przez warsztat.
          </p>
        </section>
      </div>
    </template>
  </div>
</template>
