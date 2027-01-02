<template>
  <UButton
    color="neutral"
    variant="ghost"
    aria-label="Przełącz motyw"
    @click="$colorMode.preference = $colorMode.value === 'dark' ? 'light' : 'dark'"
  >
    <UIcon name="i-lucide-moon" class="size-5 dark:hidden" />
    <UIcon name="i-lucide-sun" class="hidden size-5 dark:block" />
  </UButton>
</template>
