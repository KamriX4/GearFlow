<template>
  <div role="status" class="text-muted flex items-center justify-center gap-3 py-5 text-sm">
    <span
      aria-hidden="true"
      class="border-primary size-6 shrink-0 animate-spin rounded-full border-2 border-r-transparent motion-reduce:animate-none"
    />
    <slot />
  </div>
</template>
