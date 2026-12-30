<script setup lang="ts">
import { fuelOptions, transmissionOptions } from '~/constants/vehicle'

const emit = defineEmits<{ saved: [vehicle: ClientVehicle] }>()
const api = useClientApi()
const open = ref(false)
const saving = ref(false)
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

function reset() {
  vehicle.value = emptyVehicle()
  error.value = ''
}

async function save() {
  if (saving.value) return
  const data = vehicle.value
  if (!data.brand.trim() || !data.model.trim()) {
    error.value = 'Podaj markę i model pojazdu.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const saved = await api<ClientVehicle>('/Client/vehicles', {
      method: 'POST',
      body: {
        brand: data.brand.trim(),
        model: data.model.trim(),
        year: data.year ? Number(data.year) : null,
        licensePlate: data.licensePlate.trim() || null,
        fuelType: data.fuelType ?? null,
        transmissionType: data.transmissionType ?? null,
        vin: data.vin.trim() || null
      }
    })
    emit('saved', saved)
    open.value = false
  } catch (err) {
    const failure = err as { status?: number; data?: { message?: string } }
    if (failure.status === 401) {
      await navigateTo('/logowanie')
      return
    }
    error.value =
      failure.data?.message || 'Nie udało się dodać pojazdu. Spróbuj ponownie.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Dodaj pojazd"
    description="Zapisz auto na koncie. Termin wizyty możesz wybrać później."
    :dismissible="!saving"
    :close="!saving"
    @after:leave="reset"
  >
    <UButton icon="i-lucide-plus" color="neutral" variant="outline"
      >Dodaj pojazd</UButton
    >
    <template #body>
      <form class="space-y-5" @submit.prevent="save">
        <div class="grid grid-cols-2 gap-4">
          <UFormField label="Marka" required>
            <UInput
              v-model="vehicle.brand"
              class="w-full"
              placeholder="np. Audi"
              required
              maxlength="50"
            />
          </UFormField>
          <UFormField label="Model" required>
            <UInput
              v-model="vehicle.model"
              class="w-full"
              placeholder="np. Q3"
              required
              maxlength="50"
            />
          </UFormField>
          <UFormField label="Rok produkcji">
            <UInput
              v-model.number="vehicle.year"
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
              class="w-full uppercase"
              placeholder="np. GKA 12345"
              maxlength="15"
            />
          </UFormField>
          <label class="text-highlighted text-sm font-medium">
            Paliwo
            <select
              v-model="vehicle.fuelType"
              class="border-default bg-default focus:border-primary mt-1 block w-full rounded-lg border px-2 py-1.5 font-normal"
            >
              <option :value="undefined">Wybierz</option>
              <option v-for="fuel in fuelOptions" :key="fuel">
                {{ fuel }}
              </option>
            </select>
          </label>
          <label class="text-highlighted text-sm font-medium">
            Skrzynia biegów
            <select
              v-model="vehicle.transmissionType"
              class="border-default bg-default focus:border-primary mt-1 block w-full rounded-lg border px-2 py-1.5 font-normal"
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
              class="w-full uppercase"
              placeholder="17 znaków"
              minlength="17"
              maxlength="17"
            />
          </UFormField>
        </div>
        <UAlert v-if="error" role="alert" :title="error" color="error" />
        <div class="flex justify-end gap-3">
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
