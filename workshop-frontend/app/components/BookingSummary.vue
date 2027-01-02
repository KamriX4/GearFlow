<script setup lang="ts">
const props = defineProps<{ details: BookingDetails }>()
const vehicleFields = computed(() => {
  const car = props.details.vehicle
  return [
    { label: 'Marka i model', value: [car.brand, car.model].join(' ') },
    { label: 'Rok produkcji', value: car.year },
    {
      label: 'Numer rejestracyjny',
      value: car.licensePlate === 'BRAK' ? '' : car.licensePlate
    },
    { label: 'Rodzaj paliwa', value: car.fuelType },
    { label: 'Skrzynia biegów', value: car.transmissionType },
    { label: 'Numer VIN', value: car.vin }
  ].filter((field) => field.value)
})
</script>

<template>
  <section
    aria-label="Szczegóły zgłoszenia"
    class="divide-default grid divide-y text-left text-sm wrap-anywhere lg:grid-cols-3 lg:divide-x lg:divide-y-0"
  >
    <div class="min-w-0 pb-5 lg:pr-6 lg:pb-0">
      <h2 class="mb-3 flex items-center gap-2 text-base font-bold">
        <UIcon name="i-lucide-car" class="text-primary size-5" />
        Pojazd
      </h2>
      <dl class="grid grid-cols-1 gap-x-4 gap-y-3 min-[380px]:grid-cols-2">
        <div v-for="field in vehicleFields" :key="field.label" class="min-w-0">
          <dt class="text-muted text-xs">{{ field.label }}</dt>
          <dd class="mt-0.5 font-semibold">{{ field.value }}</dd>
        </div>
      </dl>
    </div>
    <div class="min-w-0 space-y-3 py-5 lg:px-6 lg:py-0">
      <h2 class="flex items-center gap-2 text-base font-bold">
        <UIcon name="i-lucide-wrench" class="text-primary size-5" />
        Wybrane usługi
      </h2>
      <ul class="flex flex-wrap gap-2">
        <li
          v-for="service in details.services"
          :key="service"
          class="bg-default ring-default rounded-md px-2.5 py-1 text-xs font-medium ring ring-inset"
        >
          {{ service }}
        </li>
      </ul>
      <div>
        <h3 class="text-muted text-xs">Opis objawów / zakres prac</h3>
        <p class="mt-1 whitespace-pre-wrap">{{ details.faultDescription }}</p>
      </div>
    </div>
    <div class="min-w-0 pt-5 lg:pt-0 lg:pl-6">
      <h2 class="mb-3 flex items-center gap-2 text-base font-bold">
        <UIcon name="i-lucide-user" class="text-primary size-5" />
        Dane kontaktowe
      </h2>
      <dl class="grid gap-x-4 gap-y-3 min-[380px]:grid-cols-2">
        <div v-if="details.name">
          <dt class="text-muted text-xs">Imię i nazwisko</dt>
          <dd class="mt-0.5 font-semibold">{{ details.name }}</dd>
        </div>
        <div>
          <dt class="text-muted text-xs">Telefon</dt>
          <dd class="mt-0.5 font-semibold">{{ details.contactPhone }}</dd>
        </div>
        <div v-if="details.email" class="min-[380px]:col-span-2">
          <dt class="text-muted text-xs">Adres e-mail</dt>
          <dd class="mt-0.5 font-semibold">{{ details.email }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>
