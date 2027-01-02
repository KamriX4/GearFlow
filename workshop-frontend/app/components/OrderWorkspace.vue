<script setup lang="ts">
const props = defineProps<{ orderId: number, advisor?: boolean, repair?: BookingStatus['repair'] }>()
const emit = defineEmits<{ stage: [status: string], updated: [] }>()
const api = useClientApi()
const base = '/Orders/' + props.orderId
const order = ref<OrderDetails>()
const latest = computed(() => order.value?.estimates[0])
const error = ref('')
const busy = ref(false)
const message = ref('')
const editing = ref(false)
const report = reactive({ status: '', diagnosis: '', summary: '' })
const pending = computed(() => latest.value?.status === 'Pending')
const toast = useToast()
let request = 0

async function load(reset = false) {
  const turn = ++request
  try {
    const data = await api<OrderDetails>(base)
    if (turn !== request) return
    const previous = order.value
    if (!previous || reset || previous.status !== data.status)
      report.status = data.status
    if (!previous || reset || report.diagnosis === (previous.mechanicDiagnosis ?? ''))
      report.diagnosis = data.mechanicDiagnosis ?? ''
    if (!previous || reset || report.summary === (previous.workSummary ?? ''))
      report.summary = data.workSummary ?? ''
    order.value = data
    emit('stage', data.status)
  } catch (e) {
    if (turn !== request) return
    if ([401, 403, 404].includes((e as { status: number }).status)) order.value = undefined
    error.value = 'Nie udało się odczytać zlecenia. Sprawdź konto i spróbuj ponownie.'
  }
}

async function submit(path: string, body: object, title: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await api(base + path, { method: path === '/report' ? 'PATCH' : 'POST', body })
    if (path === '/messages') message.value = ''
    await load(path === '/report')
    emit('updated')
    toast.add({ title, color: 'success' })
  } catch (e) {
    const failure = e as { status?: number, data?: { message?: string } }
    error.value = failure.data?.message || 'Nie udało się zapisać. Spróbuj ponownie.'
    if (failure.status === 409) await load()
  } finally {
    busy.value = false
  }
}

async function published() {
  editing.value = false
  error.value = ''
  await load()
  emit('updated')
  toast.add({ title: 'Kosztorys przekazany klientowi', color: 'success' })
}

async function download() {
  try {
    const data = await api(base + '/export')
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'GearFlow-' + props.orderId + '-v' + latest.value?.version + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    error.value = 'Nie udało się pobrać zaakceptowanego kosztorysu.'
  }
}

watch(() => props.repair, value => {
  if (value && !busy.value) load()
})
onMounted(() => {
  load()
  if (props.repair) return
  const refresh = () => {
    if (!document.hidden && !busy.value && !editing.value) load()
  }
  const timer = window.setInterval(refresh, 30000)
  document.addEventListener('visibilitychange', refresh)
  onBeforeUnmount(() => {
    ++request
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
  })
})
</script>

<template>
  <div class="@container min-w-0" :class="{ 'mt-5': !advisor }">
    <UAlert v-if="error" class="mb-5" role="alert" :title="error" color="error" variant="subtle">
      <template #actions>
        <UButton color="neutral" variant="outline" @click="error = ''; load()">Odśwież</UButton>
      </template>
    </UAlert>
    <p v-else-if="!order" role="status">Wczytuję zlecenie…</p>
    <div v-if="order" class="grid min-w-0 items-start gap-5" :class="{ '@3xl:grid-cols-2': order.hasClient && (latest || advisor) }">
      <UCard
        class="col-span-full min-w-0"
        :ui="{ body: repair ? '@3xl:grid @3xl:grid-cols-3 @3xl:items-center @3xl:gap-6' : '' }"
      >
        <div class="flex flex-wrap items-start justify-between gap-3 @3xl:items-center">
          <div>
            <h2 class="text-xl font-bold wrap-anywhere">Zlecenie {{ order.orderNumber }}</h2>
            <p class="text-muted mt-1 text-sm wrap-anywhere">
              <template v-if="!repair">{{ order.brand }} {{ order.model }} {{ order.licensePlate === 'BRAK' ? '' : order.licensePlate }} · </template>
              Przebieg {{ order.intakeMileage.toLocaleString('pl-PL') }} km
            </p>
          </div>
          <div v-if="!repair" class="order-last w-full @3xl:order-none @3xl:ms-auto @3xl:w-auto @3xl:text-right">
            <UBadge class="whitespace-normal" variant="subtle" :color="repairState(order.status).color">
              {{ repairState(order.status).label }}
            </UBadge>
            <p class="text-muted mt-1 text-sm">Przyjęcie · {{ intakeTime(order.receivedAt) }}</p>
          </div>
          <UButton v-if="!repair" color="neutral" variant="outline" icon="i-lucide-refresh-cw" aria-label="Odśwież zlecenie" @click="error = ''; load()" />
        </div>
        <dl
          class="mt-4 grid gap-3 text-sm wrap-anywhere empty:hidden @2xl:grid-flow-col @2xl:auto-cols-fr"
          :class="{ '@3xl:col-span-2 @3xl:mt-0': repair }"
        >
          <div v-if="!repair && order.clientFaultDescription">
            <dt class="text-muted text-xs">Zgłoszona usterka</dt>
            <dd class="whitespace-pre-wrap">{{ splitBookingDescription(order.clientFaultDescription).description }}</dd>
          </div>
          <div v-if="!advisor && order.mechanicDiagnosis">
            <dt class="text-muted text-xs">Diagnoza</dt>
            <dd class="whitespace-pre-wrap">{{ order.mechanicDiagnosis }}</dd>
          </div>
          <div v-if="!advisor && order.workSummary">
            <dt class="text-muted text-xs">Wykonane prace</dt>
            <dd class="whitespace-pre-wrap">{{ order.workSummary }}</dd>
          </div>
        </dl>
        <form v-if="advisor" class="mt-4 grid items-start gap-4 @3xl:grid-cols-[minmax(19rem,1fr)_1fr_1fr]" @submit.prevent="submit('/report', report, 'Zapisano przebieg naprawy')">
          <label class="block text-sm font-medium">Etap naprawy
            <select v-model="report.status" class="bg-default border-default mt-1 block w-full rounded-lg border p-2" :disabled="pending">
              <option
                v-for="(state, key) in repairStates" :key="key" :value="key"
                :disabled="['EstimateAccepted', 'EstimateDeclined', 'AwaitingApproval'].includes(key)">
                {{ state.label }}
              </option>
            </select>
          </label>
          <UFormField label="Diagnoza">
            <UTextarea v-model="report.diagnosis" maxlength="1500" class="w-full" :rows="2" />
          </UFormField>
          <UFormField label="Wykonane prace" help="Oba opisy będą widoczne dla klienta.">
            <UTextarea v-model="report.summary" maxlength="1500" class="w-full" :rows="2" />
          </UFormField>
          <UButton type="submit" class="justify-self-start @3xl:col-start-1 @3xl:row-start-2" color="neutral" variant="outline" :loading="busy">Zapisz przebieg naprawy</UButton>
        </form>
      </UCard>

      <UCard v-if="order.hasClient && (latest || advisor)" class="min-w-0">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 class="flex items-center gap-2 text-lg font-bold">
            <UIcon name="i-lucide-file-text" class="text-primary size-5" />Kosztorys
          </h2>
          <UButton
            v-if="advisor && !['Completed', 'Cancelled'].includes(order.status)"
            color="neutral" variant="outline" @click="editing = !editing">
            {{ editing ? 'Anuluj edycję' : latest ? 'Nowa wersja' : 'Przygotuj kosztorys' }}
          </UButton>
        </div>
        <EstimateEditor v-if="editing" :order-id="orderId" :previous="latest" @published="published" />
        <p v-else-if="!latest" class="text-muted text-sm">Nie wysłano jeszcze kosztorysu.</p>
        <template v-else>
          <details
            v-for="estimate in order.estimates" :key="estimate.version"
            :open="estimate === latest" class="border-default border-t py-3">
            <summary class="cursor-pointer text-sm font-semibold">
              Wersja {{ estimate.version }} · {{ estimateLabels[estimate.status] }} · {{ money(estimate.gross) }}
            </summary>
            <p class="text-muted mt-1 text-xs">Wysłano {{ intakeTime(estimate.publishedAt) }}</p>
            <p v-if="estimate.decidedAt" class="text-muted mt-1 text-xs">Decyzja {{ intakeTime(estimate.decidedAt) }}</p>
            <p v-if="estimate.note" class="bg-muted my-3 rounded-lg p-3 text-sm wrap-anywhere whitespace-pre-wrap">{{ estimate.note }}</p>
            <ul class="divide-default divide-y text-sm">
              <li v-for="(line, index) in estimate.lines" :key="index" class="flex justify-between gap-3 py-3">
                <div class="min-w-0">
                  <p class="text-muted text-xs">{{ line.type === 'Labor' ? 'Robocizna' : 'Część' }}</p>
                  <p class="font-semibold wrap-anywhere">{{ line.name }}</p>
                  <p class="text-muted text-xs">{{ line.quantity }} × {{ money(line.unitPriceNet) }} netto · VAT {{ line.vatRate }}%</p>
                </div>
                <span class="shrink-0 font-semibold tabular-nums">{{ money(line.gross) }}</span>
              </li>
            </ul>
            <div class="border-default border-t pt-3 text-right tabular-nums">
              <p class="text-muted text-xs">Netto {{ money(estimate.net) }} · VAT {{ money(estimate.vat) }}</p>
              <p class="mt-1 text-lg font-bold">Razem brutto {{ money(estimate.gross) }}</p>
            </div>
            <div
              v-if="!advisor && estimate === latest && pending && order.status === 'AwaitingApproval'"
              class="mt-4 flex flex-wrap justify-end gap-2">
              <UButton
                color="neutral" variant="outline" :disabled="busy"
                @click="submit('/decision', { version: estimate.version, accept: false }, 'Kosztorys odrzucony')">
                Odrzuć kosztorys
              </UButton>
              <UButton
                :disabled="busy" icon="i-lucide-check"
                @click="submit('/decision', { version: estimate.version, accept: true }, 'Kosztorys zaakceptowany')">
                Akceptuję {{ money(estimate.gross) }}
              </UButton>
            </div>
          </details>
          <UButton v-if="advisor && latest.status === 'Accepted'" variant="outline" color="neutral" icon="i-lucide-download" @click="download">
            Pobierz dane do ERP (JSON)
          </UButton>
        </template>
      </UCard>

      <UCard v-if="order.hasClient" class="min-w-0">
        <h2 class="mb-4 flex items-center gap-2 text-lg font-bold">
          <UIcon name="i-lucide-messages-square" class="text-primary size-5" />
          {{ advisor ? 'Rozmowa z klientem' : 'Rozmowa z doradcą' }}
        </h2>
        <div class="space-y-3">
          <div
            v-for="item in order.messages" :key="item.id"
            class="max-w-[92%] rounded-xl px-4 py-3 text-sm"
            :class="(item.kind === 'Advisor') === !!advisor ? 'bg-primary/10 ms-auto' : 'bg-muted'">
            <p class="text-muted mb-1 text-xs">
              {{ item.kind === 'Advisor' ? 'Doradca' : 'Klient' }} · {{ intakeTime(item.createdAt) }}
            </p>
            <p class="wrap-anywhere whitespace-pre-wrap">{{ item.text }}</p>
          </div>
        </div>
        <form class="mt-4 space-y-3" @submit.prevent="submit('/messages', { text: message }, 'Wysłano wiadomość')">
          <UFormField label="Wiadomość">
            <UTextarea v-model="message" maxlength="1000" required class="w-full" :rows="2" />
          </UFormField>
          <UButton type="submit" :disabled="busy || !message.trim()" icon="i-lucide-send">Wyślij wiadomość</UButton>
        </form>
      </UCard>
      <p v-else class="text-muted text-sm">Zlecenie gościa. Akceptacja online i wiadomości wymagają konta klienta.</p>
    </div>
  </div>
</template>
