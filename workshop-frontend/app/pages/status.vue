<script setup lang="ts">
import BookingTerm from '~/components/BookingTerm.vue'
import BookingLoading from '~/components/BookingLoading.vue'

const route = useRoute()
const config = useRuntimeConfig()
const token = computed(() => route.hash.slice(1))
const newBookingToken = useNewBookingToken()
const justSubmitted = ref(false)
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')

async function copyLink() {
  const current = token.value
  const link = new URL(statusPath(current), window.location.origin)
  try {
    await navigator.clipboard.writeText(link.href)
    if (token.value === current) copyState.value = 'copied'
  } catch {
    if (token.value === current) copyState.value = 'failed'
  }
}

const status = ref<BookingStatus>()
const repair = computed(() => status.value?.repair)
const title = computed(() => repair.value ? 'Status naprawy' : 'Status rezerwacji')
useSeoMeta({ title: () => title.value, robots: 'noindex, nofollow' })
const state = computed(() => repair.value
  ? repairState(repair.value.status)
  : status.value && bookingStates[status.value.status])
const lockerDate = ref<string>()
const missing = ref(false)
const loading = ref(false)
const failed = ref(false)
const initialLoad = computed(() => !status.value && !missing.value && (!failed.value || loading.value))
const tokenPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
let request: AbortController | undefined

async function refresh() {
  if (loading.value || missing.value) return
  if (!tokenPattern.test(token.value)) {
    missing.value = true
    return
  }
  loading.value = true
  const controller = new AbortController()
  request = controller
  try {
    const data = await $fetch<BookingStatus>('/Bookings/status', {
      baseURL: config.public.apiBase,
      method: 'POST',
      body: { token: token.value },
      signal: controller.signal,
      timeout: 8000
    })
    if (controller.signal.aborted) return
    status.value = data
    failed.value = false
  } catch (error) {
    if (controller.signal.aborted) return
    missing.value = (error as { status?: number }).status === 404
    failed.value = !missing.value
    if (missing.value) {
      status.value = undefined
      lockerDate.value = undefined
    }
  } finally {
    if (request === controller) loading.value = false
  }
}

function refreshVisible() {
  if (!document.hidden) refresh()
}

onMounted(() => {
  watch(
    token,
    (current) => {
      justSubmitted.value = newBookingToken.value === current
      newBookingToken.value = null
      copyState.value = 'idle'
      if (justSubmitted.value) window.scrollTo(0, 0)
      request?.abort()
      status.value = undefined
      lockerDate.value = undefined
      loading.value = missing.value = failed.value = false
      refresh()
    },
    { immediate: true }
  )
  const timer = window.setInterval(refreshVisible, 30000)
  document.addEventListener('visibilitychange', refreshVisible)
  onBeforeUnmount(() => {
    request?.abort()
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', refreshVisible)
  })
})
</script>

<template>
  <div class="site-width py-6 sm:py-8">
    <h1 v-if="!initialLoad || justSubmitted" class="mb-6 text-3xl font-bold tracking-tight">{{ title }}</h1>
    <div
      v-if="justSubmitted && !repair"
      class="border-default bg-muted mb-5 flex flex-wrap items-center gap-4 rounded-lg border p-4"
    >
      <div class="min-w-[12rem] flex-1">
        <h2 class="flex items-center gap-2 font-semibold" role="status">
          <UIcon name="i-lucide-send" class="text-primary size-5" />
          Zgłoszenie wysłane
        </h2>
        <p class="text-muted mt-1 text-sm">
          Zachowaj prywatny link, aby sprawdzić decyzję warsztatu i śledzić
          naprawę. Nie udostępniaj go innym osobom.
        </p>
      </div>
      <UButton
        variant="outline"
        color="neutral"
        :icon="copyState === 'copied' ? 'i-lucide-check' : 'i-lucide-copy'"
        class="max-sm:w-full max-sm:justify-center"
        @click="copyLink"
      >
        <span aria-live="polite">{{ copyState === 'copied' ? 'Skopiowano' : 'Kopiuj link' }}</span>
      </UButton>
      <p v-if="copyState === 'failed'" role="alert" class="basis-full text-sm">
        Skopiuj adres tej strony z paska adresu przeglądarki.
      </p>
    </div>
    <UCard>
      <BookingLoading v-if="initialLoad">Wczytuję status…</BookingLoading>
      <UAlert
        v-else-if="missing"
        color="warning"
        title="Nie znaleziono rezerwacji."
        description="Otwórz pełny link zapisany po wysłaniu zgłoszenia. Wizyty umówione po zalogowaniu znajdziesz też w Strefie Klienta."
      />
      <div v-else class="grid items-center gap-4" :class="{ 'sm:grid-cols-2': repair }">
        <div class="flex items-start justify-between gap-2 sm:items-center">
          <div class="min-w-0" aria-live="polite">
            <UBadge
              v-if="state"
              :icon="state.icon"
              :color="state.color"
              class="max-w-full whitespace-normal"
              size="lg"
              variant="subtle"
              >{{ state.label }}</UBadge
            >
          </div>
          <UButton
            class="ml-auto shrink-0"
            aria-label="Odśwież"
            variant="outline"
            color="neutral"
            icon="i-lucide-refresh-cw"
            :loading="loading"
            @click="refresh"
          >
            <span class="hidden sm:inline">Odśwież</span>
          </UButton>
        </div>
        <div v-if="repair" class="sm:order-first">
          <p class="text-muted text-xs font-semibold uppercase">Data przyjęcia pojazdu</p>
          <time :datetime="repair.receivedAt" class="mt-1 block text-sm font-semibold">
            {{ intakeTime(repair.receivedAt) }}
          </time>
        </div>
        <div v-else-if="status && state">
          <BookingTerm
            :drop-off-date="lockerDate"
            :preferred-date="status.preferredDate"
          />
          <UAlert
            v-if="status.status === 'Pending'"
            class="mt-4"
            color="warning"
            variant="subtle"
            :ui="{ description: 'opacity-100' }"
            title="Termin nie jest jeszcze potwierdzony."
            description="Przed przyjazdem poczekaj na potwierdzenie warsztatu."
          />
          <div v-if="status.status === 'Rejected'" class="mt-5 space-y-3">
            <h2 class="font-semibold">Powód odrzucenia</h2>
            <p class="wrap-anywhere whitespace-pre-wrap">
              {{ status.rejectionReason }}
            </p>
            <UButton
              :to="`/rezerwacja?ponow=1#${token}`"
              icon="i-lucide-calendar-plus"
            >
              Wybierz inny termin
            </UButton>
          </div>
        </div>
        <UAlert
          v-if="failed"
          :title="repair
            ? 'Nie udało się odświeżyć statusu naprawy. Spróbuj ponownie.'
            : 'Nie udało się odświeżyć statusu rezerwacji. Spróbuj ponownie.'"
          color="warning"
        />
      </div>
    </UCard>
    <BookingStatusDetails
      v-if="status && state"
      :key="token + Boolean(repair)"
      :token="token"
      :repair="repair"
      @stage="stage => { if (repair) repair.status = stage }"
      @delivery="lockerDate = $event"
    />
  </div>
</template>
