<script setup lang="ts">
import BookingLoading from '~/components/BookingLoading.vue'

const props = defineProps<{ token: string, repair?: BookingStatus['repair'] }>()
const emit = defineEmits<{ delivery: [date: string | undefined], stage: [status: string] }>()
const api = useClientApi()
const details = ref<BookingDetails>()
const phone = ref('')
const loading = ref(false)
const problem = ref<'phone' | 'account' | 'failed'>()
const incorrectPhone = ref(false)

async function loadDetails() {
  if (loading.value) return
  loading.value = true
  try {
    const data = await api<BookingDetails>('/Bookings/details', {
      method: 'POST',
      body: { token: props.token, phone: phone.value || null }
    })
    const { lockerDate, description } = splitBookingDescription(data.faultDescription)
    details.value = { ...data, faultDescription: description }
    emit('delivery', lockerDate)
    phone.value = ''
  } catch (error) {
    const status = (error as { status?: number }).status
    if (status === 403) {
      problem.value = 'phone'
      incorrectPhone.value = Boolean(phone.value)
    } else if (status === 401) problem.value = 'account'
    else problem.value = 'failed'
  } finally {
    loading.value = false
  }
}

onMounted(loadDetails)
</script>

<template>
  <UCard class="mt-5">
    <p v-if="details?.orderNumber && !details.orderId" class="mb-4 font-bold">
      Zlecenie {{ details.orderNumber }}
    </p>
    <BookingSummary v-if="details" :details="details" />
    <BookingLoading v-else-if="!problem">Wczytuję szczegóły…</BookingLoading>
    <div v-else class="max-w-lg space-y-3 text-sm">
      <h2 class="text-base font-bold">Szczegóły zgłoszenia</h2>
      <form
        v-if="problem === 'phone'"
        class="space-y-3"
        @submit.prevent="loadDetails"
      >
        <p>Podaj numer telefonu z rezerwacji, aby zobaczyć dane pojazdu, usługi i dane kontaktowe.</p>
        <UFormField label="Telefon z rezerwacji" required>
          <UInput
            v-model="phone"
            class="w-full"
            type="tel"
            autocomplete="tel"
            maxlength="40"
            required
            @input="incorrectPhone = false"
          />
        </UFormField>
        <p v-if="incorrectPhone" class="text-error" role="alert">
          Numer nie zgadza się z podanym w zgłoszeniu.
        </p>
        <UButton type="submit" :loading="loading">Pokaż szczegóły</UButton>
      </form>
      <template v-else-if="problem === 'account'">
        <p>Aby zobaczyć szczegóły, zaloguj się na konto, z którego wysłano zgłoszenie.</p>
        <UButton to="/login" variant="outline">Zaloguj się</UButton>
      </template>
      <template v-else-if="problem === 'failed'">
        <p role="alert">Nie udało się wczytać szczegółów zgłoszenia.</p>
        <UButton variant="outline" :loading="loading" @click="loadDetails">
          Spróbuj ponownie
        </UButton>
      </template>
    </div>
  </UCard>
  <OrderWorkspace
    v-if="details?.orderId"
    :key="details.orderId"
    :order-id="details.orderId"
    :repair="props.repair"
    @stage="emit('stage', $event)"
  />
</template>
