<script setup lang="ts">
useSeoMeta({ title: 'Status rezerwacji', robots: 'noindex, nofollow' })
const route = useRoute()
const config = useRuntimeConfig()
const token = computed(() => route.hash.slice(1))
const status = ref<BookingStatus>()
const state = computed(() => status.value && bookingStates[status.value.status])
const missing = ref(false)
const loading = ref(false)
const failed = ref(false)
const checked = ref('')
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
    checked.value = new Date().toLocaleTimeString('pl-PL')
    failed.value = false
  } catch (error) {
    if (controller.signal.aborted) return
    missing.value = (error as { status?: number }).status === 404
    failed.value = !missing.value
    if (missing.value) status.value = undefined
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
    () => {
      request?.abort()
      status.value = undefined
      loading.value = missing.value = failed.value = false
      checked.value = ''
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
  <div class="mx-auto max-w-xl px-4 py-12 sm:py-20">
    <h1 class="mb-6 text-3xl font-bold tracking-tight">Status rezerwacji</h1>
    <UCard>
      <UAlert
        v-if="missing"
        color="warning"
        title="Nie znaleziono rezerwacji."
        description="Otwórz pełny link z potwierdzenia zgłoszenia. Wizyty umówione po zalogowaniu znajdziesz też w Strefie Klienta."
      />
      <div v-else class="space-y-5">
        <div aria-live="polite">
          <template v-if="status && state">
            <UBadge
              :icon="state.icon"
              :color="state.color"
              size="lg"
              variant="subtle"
              >{{ state.label }}</UBadge
            >
            <p class="text-muted mt-6 text-sm">
              {{
                status.status === 'Confirmed'
                  ? 'Termin wizyty'
                  : 'Zgłoszony termin'
              }}
            </p>
            <p class="mt-1 text-xl font-bold">
              {{ visitTime(status.preferredDate) }}
            </p>
            <p v-if="status.status === 'Pending'" class="mt-4 text-sm">
              Warsztat sprawdza dostępność. Poczekaj na potwierdzenie przed
              przyjazdem.
            </p>
            <div v-if="status.status === 'Rejected'" class="mt-5 space-y-3">
              <h2 class="font-semibold">Powód odrzucenia</h2>
              <p class="wrap-anywhere whitespace-pre-wrap">
                {{ status.rejectionReason }}
              </p>
              <UButton to="/rezerwacja" icon="i-lucide-calendar-plus"
                >Wybierz inny termin</UButton
              >
            </div>
          </template>
          <p v-else-if="loading">Sprawdzam status…</p>
        </div>
        <UAlert
          v-if="failed"
          title="Nie udało się odświeżyć statusu. Wyświetlane dane mogą być nieaktualne."
          color="warning"
        />
        <div
          class="border-default flex flex-wrap items-center justify-between gap-3 border-t pt-4"
        >
          <p class="text-muted text-xs">
            <span v-if="checked" class="block">Sprawdzono o {{ checked }}</span>
            Aktualizacja co 30 sekund
          </p>
          <UButton
            variant="outline"
            color="neutral"
            icon="i-lucide-refresh-cw"
            :loading="loading"
            @click="refresh"
            >Odśwież</UButton
          >
        </div>
      </div>
    </UCard>
    <UButton
      to="/konto"
      color="neutral"
      variant="link"
      icon="i-lucide-user"
      class="mt-4"
      >Strefa Klienta</UButton
    >
  </div>
</template>
