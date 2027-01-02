<script setup lang="ts">
const route = useRoute()
const id = computed(() => Number(route.params.id))
useSeoMeta({ title: 'Szczegóły zlecenia', robots: 'noindex, nofollow' })
</script>

<template>
  <div class="site-width py-8">
    <UButton to="/konto" variant="ghost" color="neutral" icon="i-lucide-arrow-left">Powrót do Strefy Klienta</UButton>
    <h1 class="mt-4 text-3xl font-bold tracking-tight">Status naprawy</h1>
    <OrderWorkspace :key="id" :order-id="id" />
  </div>
</template>
