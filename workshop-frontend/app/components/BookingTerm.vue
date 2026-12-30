<script setup lang="ts">
defineProps<{
  preferredDate?: string
  dropOffDate?: string
}>()
</script>

<template>
  <section aria-label="Termin">
    <p class="text-xs font-semibold text-(--ui-text-muted) uppercase">Termin</p>
    <p class="mt-1 text-sm font-semibold">
      <template v-if="preferredDate">
        <span v-if="dropOffDate" class="block">
          {{ bookingDate(dropOffDate) }} · Skrytka przy biurze
        </span>
        {{ visitTime(preferredDate) }}<template v-if="dropOffDate"> · Przyjęcie auta</template>
      </template>
      <template v-else>Wybierz datę i godzinę</template>
    </p>
  </section>
</template>
