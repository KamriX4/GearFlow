<script setup lang="ts">
const api = useClientApi()
const emit = defineEmits<{ role: [role: OrderInbox['role']] }>()
const route = useRoute()
const open = ref(false)
const inbox = ref<OrderInbox>()
const error = ref('')
const reading = ref(false)
let revision = 0

async function load(reset = false) {
  const request = ++revision
  if (reset) {
    inbox.value = undefined
    open.value = false
  }
  try {
    const data = await api<OrderInbox>('/Orders/inbox')
    if (request !== revision) return
    inbox.value = data
    emit('role', data.role)
    error.value = ''
  } catch {
    if (request === revision) error.value = 'Nie udało się odświeżyć powiadomień.'
  }
}

async function markRead(item?: InboxItem) {
  const last = item ?? inbox.value?.items?.[0]
  if (!last || item?.read || reading.value) return
  reading.value = true
  try {
    await api('/Orders/inbox/' + last.id + '/read', { method: 'POST', query: { single: !!item } })
    await load()
  } catch {
    error.value = 'Nie udało się oznaczyć powiadomień.'
  } finally {
    reading.value = false
  }
}

function label(item: InboxItem) {
  if (item.kind === 'Status') return repairState(item.text).label
  if (item.kind === 'Booking') return bookingStates[item.text as keyof typeof bookingStates]?.label
  if (item.kind === 'Advisor') return 'Wiadomość od doradcy'
  return item.text
}

watch(open, visible => { if (visible) load() })
watch(() => route.fullPath, () => load(true))
onMounted(() => {
  load()
  const refresh = () => { if (!document.hidden && inbox.value?.role === 'Client') load() }
  const timer = window.setInterval(refresh, 30000)
  document.addEventListener('visibilitychange', refresh)
  onBeforeUnmount(() => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', refresh)
  })
})
</script>

<template>
  <UPopover
    v-if="inbox?.role === 'Client'"
    v-model:open="open"
    :content="{ align: 'end', sideOffset: 12, collisionPadding: 12 }"
    :ui="{ content: 'w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl' }"
  >
    <UButton
      icon="i-lucide-bell"
      color="neutral"
      variant="ghost"
      class="relative me-1"
      :aria-label="'Powiadomienia, nieprzeczytane ' + inbox.unread"
    >
      <span
        v-if="inbox.unread"
        aria-hidden="true"
        class="bg-primary absolute -top-1.5 grid h-[22px] place-items-center rounded-full font-sans text-[11px] leading-none font-bold tracking-normal text-white tabular-nums ring-2 ring-(--ui-bg)"
        :class="inbox.unread > 99 ? '-end-2 px-1' : '-end-1 w-[22px]'"
      >{{ inbox.unread > 99 ? '99+' : inbox.unread }}</span>
    </UButton>
    <template #content>
      <section aria-label="Powiadomienia" class="divide-default divide-y">
        <div class="flex flex-wrap items-center justify-between gap-1 px-4 py-3">
          <h2 class="font-bold">Powiadomienia</h2>
          <UButton v-if="inbox.unread" size="xs" variant="link" :loading="reading" @click="markRead()">
            Oznacz jako przeczytane
          </UButton>
        </div>
        <p v-if="error" role="alert" class="text-error p-4 text-sm">{{ error }}</p>
        <p v-else-if="!inbox.items?.length" class="text-muted p-5 text-sm">Nie masz jeszcze powiadomień.</p>
        <div v-else class="divide-default max-h-[60dvh] divide-y overflow-y-auto">
          <NuxtLink
            v-for="item in inbox.items"
            :key="item.id"
            :to="visitPath(item.trackingToken, item.orderId)"
            class="hover:bg-muted grid grid-cols-[5.25rem_1fr] gap-3 p-4"
            @click="open = false; markRead(item)"
          >
            <time :datetime="item.createdAt" class="text-muted text-xs tabular-nums">
              <span class="text-highlighted mb-1 block text-sm font-semibold">{{ intakeTime(item.createdAt).slice(-5) }}</span>
              {{ intakeTime(item.createdAt).slice(0, 10) }}
            </time>
            <span class="min-w-0 text-sm wrap-anywhere">
              <span v-if="item.orderNumber" class="text-muted block text-xs">{{ item.orderNumber }}</span>
              <span class="font-semibold">
                <span v-if="!item.read" class="bg-primary me-1 inline-block size-2 rounded-full" />
                {{ label(item) }}
              </span>
              <span v-if="item.kind === 'Advisor'" class="text-muted line-clamp-2">{{ item.text }}</span>
            </span>
          </NuxtLink>
        </div>
      </section>
    </template>
  </UPopover>
</template>
