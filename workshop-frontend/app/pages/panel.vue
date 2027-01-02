<script setup lang="ts">
definePageMeta({ layout: false })
useSeoMeta({ title: 'Panel doradcy', robots: 'noindex, nofollow' })
const api = useClientApi()
const orders = ref<OrderRow[]>()
const selected = ref<number>()
const error = ref('')
const search = ref('')
const open = ref(false)
const loading = ref(false)
const group = ref('all')
const filters = [
  { id: 'all', label: 'Wszystkie zlecenia', icon: 'i-lucide-clipboard-list', tone: 'bg-primary/10 text-primary' },
  { id: 'approval', label: 'Czekają na decyzję', icon: 'i-lucide-file-clock', tone: 'bg-warning/10 text-warning' },
  { id: 'active', label: 'W serwisie', icon: 'i-lucide-wrench', tone: 'bg-info/10 text-info' },
  { id: 'ready', label: 'Do odbioru', icon: 'i-lucide-circle-check', tone: 'bg-success/10 text-success' }
]

function stageGroup(status: string) {
  if (status === 'Ready') return 'ready'
  if (status === 'AwaitingApproval') return 'approval'
  if (['Completed', 'Cancelled', 'Rejected'].includes(status)) return 'closed'
  return 'active'
}

const totals = computed(() => {
  const counts: Record<string, number> = { all: orders.value?.length ?? 0, approval: 0, active: 0, ready: 0 }
  for (const order of orders.value ?? []) {
    const key = stageGroup(order.status)
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
})
const filtered = computed(() => (orders.value ?? []).filter(o =>
  (group.value === 'all' || stageGroup(o.status) === group.value)
  && [o.orderNumber, o.brand, o.model, o.licensePlate].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())
))

function select(id: number) {
  selected.value = id
  open.value = false
}

function filterOrders(id: string) {
  group.value = id
  search.value = ''
  if (!filtered.value.some(o => o.id === selected.value)) selected.value = filtered.value[0]?.id
  if (filtered.value.length > 1 && window.matchMedia('(max-width: 1023px)').matches) open.value = true
}

async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    orders.value = await api<OrderRow[]>('/Orders')
    if (!orders.value.some(o => o.id === selected.value)) selected.value = filtered.value[0]?.id
  } catch (e) {
    const status = (e as { status: number }).status
    if (status === 401 || status === 403) orders.value = undefined
    if (status === 401) return navigateTo('/logowanie', { replace: true })
    error.value = status === 403 ? 'Panel wymaga konta doradcy lub administratora.' : 'Nie udało się pobrać zleceń.'
  } finally {
    loading.value = false
  }
}

function updateStage(status: string) {
  const row = orders.value?.find(order => order.id === selected.value)
  if (row) row.status = status
  if (group.value !== 'all' && group.value !== stageGroup(status)) group.value = 'all'
}

async function received(id: number) {
  search.value = ''
  group.value = 'all'
  await load()
  select(id)
}

async function logout() {
  try {
    await api('/Auth/logout', { method: 'POST' })
    await navigateTo('/logowanie', { replace: true })
  } catch {
    error.value = 'Nie udało się wylogować.'
  }
}
onMounted(load)
</script>

<template>
  <UDashboardGroup unit="px" :persistent="false" class="bg-page">
    <UDashboardSidebar
      v-model:open="open"
      :min-size="260"
      :default-size="300"
      :max-size="440"
      resizable
      class="bg-default"
      :menu="{ title: 'Zlecenia', description: 'Wyszukaj i wybierz zlecenie' }"
    >
      <template #header>
        <NuxtLink to="/" class="flex items-center gap-2.5 text-xl font-bold tracking-tight">
          <span class="bg-primary grid size-8 place-items-center rounded-lg text-white">
            <UIcon name="i-lucide-wrench" class="size-5" />
          </span>
          <span>Gear<span class="text-primary">Flow</span></span>
        </NuxtLink>
      </template>
      <template #default>
        <UInput v-model="search" class="w-full" icon="i-lucide-search" aria-label="Szukaj zleceń" placeholder="Numer zlecenia lub pojazd" />
        <div class="flex items-center justify-between">
          <h2 class="text-muted text-xs font-semibold tracking-wider uppercase">Zlecenia · {{ filtered.length }}</h2>
          <UButton aria-label="Odśwież listę" variant="ghost" color="neutral" icon="i-lucide-refresh-cw" :loading="loading" @click="load" />
        </div>
        <p v-if="orders && !filtered.length" class="text-muted text-sm">Brak pasujących zleceń.</p>
        <div class="space-y-2">
          <button
            v-for="order in filtered"
            :key="order.id"
            type="button"
            class="bg-default hover:border-primary w-full rounded-xl border p-3 text-left transition wrap-anywhere"
            :aria-pressed="selected === order.id"
            :class="selected === order.id ? 'border-primary' : 'border-default'"
            @click="select(order.id)"
          >
            <span class="text-muted flex flex-wrap justify-between gap-1 text-xs">
              <span>{{ order.orderNumber }}</span>
              <span v-if="order.licensePlate !== 'BRAK'">{{ order.licensePlate }}</span>
            </span>
            <span class="mt-1 mb-2 block font-bold">{{ order.brand }} {{ order.model }}</span>
            <UBadge variant="subtle" class="whitespace-normal" :color="repairState(order.status).color">{{ repairState(order.status).label }}</UBadge>
          </button>
        </div>
      </template>
      <template #footer>
        <UButton to="/" variant="ghost" color="neutral" icon="i-lucide-arrow-left">Strona główna</UButton>
      </template>
    </UDashboardSidebar>
    <UDashboardPanel id="advisor" :ui="{ body: 'gap-5 sm:gap-5' }">
      <template #header>
        <UDashboardNavbar class="bg-default">
          <template #toggle>
            <UDashboardSidebarToggle aria-label="Lista zleceń" />
          </template>
          <template #left>
            <h1 class="truncate text-lg font-bold">
              <NuxtLink to="/panel">Panel doradcy</NuxtLink>
            </h1>
          </template>
          <template #right>
            <ThemeSwitch />
            <AccountSettings v-if="orders" compact />
            <UButton class="client-action" color="neutral" variant="outline" aria-label="Wyloguj się" icon="i-lucide-log-out" @click="logout">
              <span class="hidden sm:inline">Wyloguj się</span>
            </UButton>
          </template>
        </UDashboardNavbar>
      </template>
      <template #body>
        <UAlert v-if="error" color="error" role="alert" :title="error" />
        <p v-else-if="!orders" role="status">Wczytuję zlecenia…</p>
        <template v-if="orders">
          <AdvisorBookings @received="received" />
          <section aria-label="Filtry zleceń" class="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <button
              v-for="filter in filters"
              :key="filter.id"
              type="button"
              :aria-pressed="group === filter.id"
              class="bg-default hover:border-primary flex items-center gap-3 rounded-xl border p-3 text-left transition sm:p-4"
              :class="group === filter.id ? 'border-primary' : 'border-default'"
              @click="filterOrders(filter.id)"
            >
              <span class="hidden size-10 shrink-0 place-items-center rounded-lg sm:grid" :class="filter.tone">
                <UIcon :name="filter.icon" class="size-5" />
              </span>
              <span>
                <span class="text-muted block text-xs font-medium sm:text-sm">{{ filter.label }}</span>
                <span class="text-2xl font-bold tabular-nums">{{ totals[filter.id] }}</span>
              </span>
            </button>
          </section>
          <OrderWorkspace v-if="selected" :key="selected" :order-id="selected" advisor @stage="updateStage" @updated="load" />
          <UCard v-else>
            <p class="font-semibold">Brak zleceń w tej kategorii.</p>
            <UButton v-if="orders.length" class="mt-3" variant="outline" color="neutral" @click="filterOrders('all')">Pokaż wszystkie zlecenia</UButton>
          </UCard>
        </template>
      </template>
    </UDashboardPanel>
  </UDashboardGroup>
</template>
