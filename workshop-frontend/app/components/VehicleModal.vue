<script setup lang="ts">
import { fuelOptions, transmissionOptions } from '~/constants/vehicle'

interface VehicleDetails extends ClientVehicle {
  engineCode: string | null
  mileage: number | null
  technicalInspectionDate: string | null
  insuranceExpiryDate: string | null
  nextOilChangeMileage: number | null
}

const props = defineProps<{ car?: ClientVehicle }>()
const emit = defineEmits<{ saved: [vehicle: ClientVehicle], refreshed: [vehicle: ClientVehicle] }>()
const api = useClientApi()
const open = ref(false)
const saving = ref(false)
const loading = ref(false)
const stored = ref<VehicleDetails>()
const error = ref('')
const maxYear = new Date().getFullYear() + 1

function emptyVehicle() {
  return {
    brand: '',
    model: '',
    year: undefined as number | undefined,
    licensePlate: '',
    fuelType: undefined as string | undefined,
    transmissionType: undefined as string | undefined,
    vin: ''
  }
}
const vehicle = ref(emptyVehicle())

const hasPlate = computed(() => !!stored.value?.licensePlate.trim() && stored.value.licensePlate !== 'BRAK')
const additions = computed(() => {
  const data = vehicle.value
  const car = stored.value
  return {
    year: car?.year == null && data.year ? Number(data.year) : null,
    licensePlate: hasPlate.value ? null : data.licensePlate.trim() || null,
    fuelType: car?.fuelType?.trim() ? null : data.fuelType ?? null,
    transmissionType: car?.transmissionType?.trim() ? null : data.transmissionType ?? null,
    vin: car?.vin?.trim() ? null : data.vin.trim() || null
  }
})
const dirty = computed(() => Object.values(additions.value).some(Boolean))
const workshopData = computed(() => {
  const car = stored.value
  if (!car) return []
  const distance = (km: number | null) => km == null ? null : `${km.toLocaleString('pl-PL')} km`
  const date = (value: string | null) => value && value.split('-').reverse().join('.')
  return [
    ['Kod silnika', car.engineCode],
    ['Przebieg', distance(car.mileage)],
    ['Badanie techniczne do', date(car.technicalInspectionDate)],
    ['Ubezpieczenie do', date(car.insuranceExpiryDate)],
    ['Następna wymiana oleju', distance(car.nextOilChangeMileage)]
  ].filter(([, value]) => value)
})

function showDetails(car: VehicleDetails) {
  stored.value = car
  vehicle.value = {
    brand: car.brand,
    model: car.model,
    year: car.year ?? undefined,
    licensePlate: hasPlate.value ? car.licensePlate : '',
    fuelType: car.fuelType?.trim() || undefined,
    transmissionType: car.transmissionType?.trim() || undefined,
    vin: car.vin?.trim() || ''
  }
}

async function loadDetails(signal?: AbortSignal) {
  if (!props.car) return
  loading.value = true
  error.value = ''
  try {
    const car = await api<VehicleDetails>(`/Client/vehicles/${props.car.id}`, { signal })
    if (signal?.aborted) return
    showDetails(car)
    emit('refreshed', car)
  } catch (err) {
    if (signal?.aborted) return
    if ((err as { status?: number }).status === 401) return navigateTo('/logowanie')
    stored.value = undefined
    error.value = 'Nie udało się wczytać danych pojazdu.'
  } finally {
    if (!signal?.aborted) loading.value = false
  }
}

watch(open, (visible, _, onCleanup) => {
  if (!visible) return
  vehicle.value = emptyVehicle()
  stored.value = undefined
  error.value = ''
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  loadDetails(controller.signal)
})

async function save() {
  if (saving.value || (props.car && (!stored.value || !dirty.value))) return
  const data = vehicle.value
  if (!data.brand.trim() || !data.model.trim()) {
    error.value = 'Podaj markę i model pojazdu.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const body = { brand: data.brand.trim(), model: data.model.trim(), ...additions.value }
    if (props.car) {
      const saved = await api<VehicleDetails>(`/Client/vehicles/${props.car.id}`, { method: 'PATCH', body })
      showDetails(saved)
      emit('saved', saved)
    } else {
      const saved = await api<ClientVehicle>('/Client/vehicles', { method: 'POST', body })
      emit('saved', saved)
      open.value = false
    }
  } catch (err) {
    const failure = err as { status?: number; data?: { message?: string } }
    if (failure.status === 401) {
      await navigateTo('/logowanie')
      return
    }
    if (failure.status === 409) {
      await loadDetails()
      if (!stored.value) return
      vehicle.value.year ??= data.year
      vehicle.value.licensePlate ||= data.licensePlate
      vehicle.value.fuelType ||= data.fuelType
      vehicle.value.transmissionType ||= data.transmissionType
      vehicle.value.vin ||= data.vin
    }
    error.value = failure.data?.message || 'Nie udało się zapisać pojazdu. Spróbuj ponownie.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="car ? 'Szczegóły pojazdu' : 'Dodaj pojazd'"
    :description="car
      ? 'Możesz uzupełnić puste pola. Zapisane dane może poprawić tylko warsztat.'
      : 'Zapisz auto na koncie. Termin wizyty możesz wybrać później.'"
    :dismissible="!saving"
    :ui="{
      content: 'bg-default scheme-light dark:scheme-dark',
      wrapper: 'ps-9',
      title: 'text-lg font-bold'
    }"
  >
    <slot>
      <UButton icon="i-lucide-plus" color="neutral" variant="outline" class="client-action">
        Dodaj pojazd
      </UButton>
    </slot>
    <template #close>
      <UButton
        aria-label="Powrót do Strefy Klienta"
        icon="i-lucide-arrow-left"
        class="absolute start-3 top-4"
        color="neutral"
        variant="ghost"
        :disabled="saving"
      />
    </template>
    <template #body>
      <p v-if="loading" role="status">Wczytuję dane pojazdu…</p>
      <div v-else-if="car && !stored" class="space-y-3">
        <p role="alert">{{ error }}</p>
        <UButton variant="outline" @click="loadDetails()">Spróbuj ponownie</UButton>
      </div>
      <form v-else class="space-y-5" @submit.prevent="save">
        <fieldset :disabled="saving" class="grid grid-cols-2 gap-4">
          <UFormField label="Marka" :required="!stored">
            <UInput
              v-model="vehicle.brand"
              :readonly="!!stored"
              class="w-full"
              placeholder="np. Audi"
              required
              maxlength="50"
            />
          </UFormField>
          <UFormField label="Model" :required="!stored">
            <UInput
              v-model="vehicle.model"
              :readonly="!!stored"
              class="w-full"
              placeholder="np. Q3"
              required
              maxlength="50"
            />
          </UFormField>
          <UFormField label="Rok produkcji">
            <UInput
              v-model.number="vehicle.year"
              :readonly="stored?.year != null"
              type="number"
              class="w-full"
              placeholder="np. 2018"
              :min="1950"
              :max="maxYear"
            />
          </UFormField>
          <UFormField label="Nr rejestracyjny">
            <UInput
              v-model="vehicle.licensePlate"
              :readonly="hasPlate"
              class="w-full uppercase"
              placeholder="np. GKA 12345"
              maxlength="15"
            />
          </UFormField>
          <label class="text-highlighted text-sm font-medium">
            Paliwo
            <input v-if="stored?.fuelType?.trim()" readonly :value="stored.fuelType" />
            <select
              v-else
              v-model="vehicle.fuelType"
            >
              <option :value="undefined">Wybierz</option>
              <option v-for="fuel in fuelOptions" :key="fuel">
                {{ fuel }}
              </option>
            </select>
          </label>
          <label class="text-highlighted text-sm font-medium">
            Skrzynia biegów
            <input v-if="stored?.transmissionType?.trim()" readonly :value="stored.transmissionType" />
            <select
              v-else
              v-model="vehicle.transmissionType"
            >
              <option :value="undefined">Wybierz</option>
              <option v-for="gearbox in transmissionOptions" :key="gearbox">
                {{ gearbox }}
              </option>
            </select>
          </label>
          <UFormField label="VIN" class="col-span-2">
            <UInput
              v-model="vehicle.vin"
              :readonly="!!stored?.vin?.trim()"
              class="w-full uppercase"
              placeholder="17 znaków"
              minlength="17"
              maxlength="17"
            />
          </UFormField>
        </fieldset>
        <dl v-if="workshopData.length" class="border-default grid grid-cols-2 gap-3 border-t pt-4 text-sm">
          <div v-for="[label, value] in workshopData" :key="label">
            <dt class="text-muted">{{ label }}</dt>
            <dd class="font-semibold wrap-anywhere">{{ value }}</dd>
          </div>
        </dl>
        <UAlert v-if="error" role="alert" :title="error" color="error" variant="subtle" />
        <div v-if="car" class="space-y-3">
          <UButton
            type="submit"
            block
            :color="dirty ? 'primary' : 'neutral'"
            :variant="dirty ? 'solid' : 'outline'"
            :loading="saving"
            :disabled="!dirty"
            icon="i-lucide-check"
          >
            Zapisz zmiany
          </UButton>
          <UButton
            :to="{ path: '/rezerwacja', query: { pojazd: car.id } }"
            :disabled="saving || dirty"
            block
            :color="dirty ? 'neutral' : 'primary'"
            :variant="dirty ? 'outline' : 'solid'"
            icon="i-lucide-calendar-plus"
          >
            Umów wizytę dla tego pojazdu
          </UButton>
        </div>
        <div v-else class="flex justify-end gap-3">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            :disabled="saving"
            @click="open = false"
            >Anuluj</UButton
          >
          <UButton type="submit" :loading="saving" icon="i-lucide-check"
            >Zapisz pojazd</UButton
          >
        </div>
      </form>
    </template>
  </UModal>
</template>

<style scoped>
fieldset :deep(input),
fieldset select {
  height: 2.5rem;
  background-color: var(--ui-bg);
  color: var(--ui-text);
}

fieldset label > input,
fieldset select {
  display: block;
  width: 100%;
  margin-top: 0.25rem;
  padding-inline: 0.625rem;
  border: 1px solid var(--ui-border);
  border-radius: 0.5rem;
  font-weight: normal;
}

fieldset select:focus {
  outline: 2px solid var(--ui-primary);
}

fieldset :deep(input::placeholder) {
  color: color-mix(in srgb, var(--ui-text) 70%, transparent);
}

fieldset :deep(input:not([readonly]):not(:focus)),
fieldset select:not(:focus) {
  border-color: var(--ui-border-accented);
}

fieldset :deep(input[readonly]),
form :deep(:is(button:disabled, [aria-disabled='true'])) {
  background-color: var(--gf-page);
  color: var(--ui-text-muted);
  opacity: 1;
}
</style>
