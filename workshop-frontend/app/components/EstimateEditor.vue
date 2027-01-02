<script setup lang="ts">
const props = defineProps<{ orderId: number, previous?: Estimate }>()
const emit = defineEmits<{ published: [] }>()
const api = useClientApi()
const busy = ref(false)
const error = ref('')
const note = ref('')
const newLine = (): EstimateLine => ({ type: 'Labor', name: '', quantity: 1, unitPriceNet: 0, vatRate: 23 })
const lines = ref<EstimateLine[]>(props.previous?.lines.map(({ type, name, quantity, unitPriceNet, vatRate }) =>
  ({ type, name, quantity, unitPriceNet, vatRate })) ?? [newLine()])

function gross(line: EstimateLine) {
  const net = Math.round(Math.round(line.quantity * 100) * Math.round(line.unitPriceNet * 100) / 100)
  return (net + Math.round(net * line.vatRate / 100)) / 100
}

async function publish() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await api('/Orders/' + props.orderId + '/estimates', {
      method: 'POST',
      body: { previousVersion: props.previous?.version ?? 0, lines: lines.value, note: note.value }
    })
    emit('published')
  } catch (e) {
    error.value = (e as { data?: { message?: string } }).data?.message || 'Nie udało się opublikować kosztorysu.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="publish">
    <h3 class="font-bold">Nowy kosztorys · wersja {{ (previous?.version ?? 0) + 1 }}</h3>
    <fieldset v-for="(line, index) in lines" :key="index" class="border-default bg-page min-w-0 space-y-3 rounded-xl border p-3">
      <div class="flex items-center justify-between">
        <span class="text-sm font-semibold">Pozycja {{ index + 1 }}</span>
        <UButton
          v-if="lines.length > 1" type="button" color="neutral" variant="ghost" icon="i-lucide-trash-2"
          :aria-label="'Usuń pozycję ' + (index + 1)" @click="lines.splice(index, 1)" />
      </div>
      <div class="grid gap-3 sm:grid-cols-[9rem_1fr]">
        <label class="text-sm font-medium">Rodzaj
          <select v-model="line.type" class="bg-default border-default mt-1 block h-9 w-full rounded-lg border px-2">
            <option value="Labor">Robocizna</option>
            <option value="Part">Część</option>
          </select>
        </label>
        <UFormField label="Nazwa pozycji">
          <UInput v-model.trim="line.name" required maxlength="250" class="w-full" :ui="{ base: 'bg-default' }" />
        </UFormField>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <UFormField label="Ilość">
          <UInput v-model.number="line.quantity" type="number" min="0.01" max="10000" step="0.01" class="w-full" :ui="{ base: 'bg-default' }" required />
        </UFormField>
        <UFormField label="Cena netto">
          <UInput v-model.number="line.unitPriceNet" type="number" min="0" max="1000000" step="0.01" class="w-full" :ui="{ base: 'bg-default' }" required />
        </UFormField>
        <UFormField label="VAT (%)">
          <UInput v-model.number="line.vatRate" type="number" min="0" max="100" step="1" class="w-full" :ui="{ base: 'bg-default' }" required />
        </UFormField>
      </div>
      <p class="text-right text-sm tabular-nums">{{ money(gross(line)) }} brutto</p>
    </fieldset>
    <UButton v-if="lines.length < 100" type="button" icon="i-lucide-plus" variant="outline" color="neutral" @click="lines.push(newLine())">
      Dodaj pozycję
    </UButton>
    <UFormField label="Komentarz do kosztorysu">
      <UTextarea v-model.trim="note" :rows="2" maxlength="1000" class="w-full" />
    </UFormField>
    <p class="text-right font-bold">Razem brutto {{ money(lines.reduce((sum, line) => sum + gross(line), 0)) }}</p>
    <p v-if="error" role="alert" class="text-error text-sm">{{ error }}</p>
    <UButton block type="submit" :loading="busy" icon="i-lucide-send">Wyślij do akceptacji</UButton>
  </form>
</template>
