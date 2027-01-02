<script setup lang="ts">
interface Visit {
  id: number
  status: 'Pending' | 'Confirmed'
  preferredDate: string
  name: string | null
  contactPhone: string
  brand: string
  model: string
  licensePlate: string
  faultDescription: string
  services: string[]
}

const emit = defineEmits<{ received: [id: number] }>()
const api = useClientApi()
const visits = ref<Visit[]>([])
const pending = computed(() => visits.value.filter(v => v.status === 'Pending').length)
const open = ref(false)
const busy = ref(false)
const error = ref('')
const failed = ref(false)
const action = ref<{ id: number, kind: 'receive' | 'reject' }>()
const mileage = ref<number>()
const reason = ref('')
const toast = useToast()
let revision = 0

async function load() {
  const turn = ++revision
  try {
    const data = await api<Visit[]>('/Bookings/queue')
    if (turn !== revision) return
    visits.value = data
    failed.value = false
  } catch {
    if (turn === revision) failed.value = true
  }
}

function edit(id: number, kind: 'receive' | 'reject') {
  reason.value = ''
  mileage.value = undefined
  error.value = ''
  action.value = { id, kind }
}

async function submit(visit: Visit, kind: 'confirm' | 'reject' | 'receive') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  ++revision
  try {
    if (kind === 'receive') {
      const order = await api<{ id: number }>('/WorkOrders/from-booking/' + visit.id, {
        method: 'POST', body: { intakeMileage: mileage.value }
      })
      open.value = false
      emit('received', order.id)
    } else {
      await api('/Bookings/' + visit.id + '/status', {
        method: 'PATCH',
        body: {
          status: kind === 'confirm' ? 'Confirmed' : 'Rejected',
          expectedStatus: visit.status,
          rejectionReason: kind === 'reject' ? reason.value.trim() : null
        }
      })
    }
    toast.add({
      title: { confirm: 'Potwierdzono wizytę', reject: 'Odrzucono rezerwację', receive: 'Utworzono zlecenie' }[kind],
      color: 'success'
    })
    action.value = undefined
    await load()
  } catch (e) {
    const failure = e as { status?: number, data?: { message?: string } }
    error.value = failure.data?.message || 'Nie udało się zapisać decyzji.'
    if (failure.status === 409) {
      action.value = undefined
      await load()
    }
  } finally {
    busy.value = false
  }
}

watch(open, visible => {
  action.value = undefined
  error.value = ''
  if (visible) load()
})
onMounted(() => {
  load()
  const refresh = () => { if (!document.hidden && !busy.value && !action.value) load() }
  const timer = window.setInterval(refresh, 30000)
  document.addEventListener('visibilitychange', refresh)
  onBeforeUnmount(() => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
  })
})
</script>

<template>
  <UModal v-model:open="open" title="Rezerwacje" description="Potwierdź termin. Po przyjeździe auta wpisz przebieg, aby utworzyć zlecenie." :dismissible="!busy" :ui="{ content: 'sm:max-w-2xl' }">
    <button type="button" class="bg-default border-default hover:border-primary flex items-center gap-3 rounded-xl border p-4 text-left">
      <UIcon name="i-lucide-calendar-days" class="text-primary size-5 shrink-0" />
      <span class="font-semibold">Rezerwacje</span>
      <UBadge color="neutral" variant="subtle">{{ visits.length }}</UBadge>
      <span v-if="failed" class="text-error text-xs">Odśwież listę</span>
      <span v-else-if="pending" class="text-primary text-sm font-semibold">Do decyzji · {{ pending }}</span>
      <UIcon name="i-lucide-chevron-right" class="ms-auto size-4 shrink-0" />
    </button>
    <template #body>
      <div class="space-y-4">
        <p v-if="failed || error" role="alert" class="text-error text-sm">{{ error || 'Nie udało się pobrać rezerwacji.' }}</p>
        <UButton v-if="failed" variant="outline" color="neutral" @click="load">Odśwież rezerwacje</UButton>
        <p v-else-if="!visits.length" class="text-muted text-sm">Brak rezerwacji oczekujących na decyzję lub przyjęcie auta.</p>
        <article v-for="visit in visits" :key="visit.id" class="border-default space-y-3 rounded-xl border p-4 text-sm wrap-anywhere">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <time class="font-semibold">{{ visitTime(visit.preferredDate) }}</time>
            <UBadge variant="subtle" :color="bookingStates[visit.status].color">{{ bookingStates[visit.status].label }}</UBadge>
          </div>
          <div>
            <h3 class="text-lg font-bold">{{ visit.brand }} {{ visit.model }} {{ visit.licensePlate === 'BRAK' ? '' : visit.licensePlate }}</h3>
            <p>{{ visit.name }} · {{ visit.contactPhone }}</p>
          </div>
          <p v-if="visit.services.length" class="font-semibold">{{ visit.services.join(' · ') }}</p>
          <p class="whitespace-pre-wrap">{{ visit.faultDescription }}</p>
          <form v-if="action && action.id === visit.id" class="space-y-3" @submit.prevent="submit(visit, action.kind)">
            <UFormField v-if="action.kind === 'receive'" label="Przebieg przy przyjęciu (km)">
              <UInput v-model.number="mileage" type="number" min="0" max="2147483647" step="1" required class="w-full" />
            </UFormField>
            <UFormField v-else label="Powód odrzucenia">
              <UTextarea v-model="reason" required maxlength="500" class="w-full" />
            </UFormField>
            <UButton type="submit" :loading="busy" :disabled="action.kind === 'reject' && !reason.trim()">
              {{ action.kind === 'receive' ? 'Utwórz zlecenie' : 'Potwierdź odrzucenie' }}
            </UButton>
            <UButton color="neutral" variant="ghost" :disabled="busy" @click="action = undefined">Anuluj</UButton>
          </form>
          <div v-else class="flex flex-wrap gap-2">
            <template v-if="visit.status === 'Pending'">
              <UButton :disabled="busy" @click="submit(visit, 'confirm')">Potwierdź wizytę</UButton>
              <UButton color="neutral" variant="outline" :disabled="busy" @click="edit(visit.id, 'reject')">Odrzuć</UButton>
            </template>
            <UButton v-else :disabled="busy" @click="edit(visit.id, 'receive')">Przyjmij pojazd</UButton>
          </div>
        </article>
      </div>
    </template>
  </UModal>
</template>
