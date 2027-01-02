<script setup lang="ts">
const props = defineProps<{ emailChange: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const api = useClientApi()
const toast = useToast()
const currentPassword = ref('')
const newEmail = ref('')
const newPassword = ref('')
const repeat = ref('')
const challenge = ref<{ verificationId: string, address: string }>()
const code = ref('')
const busy = ref(false)
const error = ref('')

function reset() {
  error.value = ''
  challenge.value = undefined
  currentPassword.value = newPassword.value = repeat.value = code.value = ''
}

async function submit() {
  if (busy.value) return
  error.value = ''
  if (!challenge.value && !props.emailChange) {
    if (newPassword.value !== repeat.value) {
      error.value = 'Hasła muszą być identyczne.'
      return
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(newPassword.value)
      || new TextEncoder().encode(newPassword.value).length > 72 || currentPassword.value === newPassword.value) {
      error.value = 'Wybierz inne hasło zgodne z wymaganiami (do 72 bajtów).'
      return
    }
  }
  busy.value = true
  emit('busy', true)
  try {
    const confirming = !!challenge.value
    const response = await api<{ verificationId: string, address: string } | undefined>(confirming ? '/Account/confirm' : '/Account/change', {
      method: 'POST',
      body: confirming
        ? { verificationId: challenge.value!.verificationId, code: code.value }
        : {
            currentPassword: currentPassword.value,
            ...(props.emailChange ? { newEmail: newEmail.value } : { newPassword: newPassword.value })
          }
    })
    reset()
    if (response) {
      challenge.value = response
      return
    }
    toast.add({ title: 'Zmiana zapisana. Zaloguj się ponownie.', color: 'success' })
    await navigateTo('/logowanie', { replace: true })
  } catch (e) {
    const failure = e as { status?: number, data?: { message?: string } }
    error.value = failure.data?.message || (failure.status === 429
      ? 'Przekroczono limit prób. Spróbuj ponownie później.'
      : 'Nie udało się potwierdzić zmiany. Sprawdź dane i spróbuj ponownie.')
  } finally {
    busy.value = false
    emit('busy', false)
  }
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="submit">
    <template v-if="challenge">
      <p class="text-sm wrap-anywhere" role="status">
        Kod wysłaliśmy na <strong>{{ challenge.address }}</strong>. Jest ważny przez 10 minut.
      </p>
      <UFormField label="Kod z wiadomości e-mail">
        <UInput :key="challenge.verificationId" v-model="code" class="w-full" maxlength="6" pattern="[0-9]{6}" inputmode="numeric" autocomplete="one-time-code" required />
      </UFormField>
      <UButton type="submit" block :loading="busy">Potwierdź kod</UButton>
      <UButton type="button" block variant="ghost" color="neutral" :disabled="busy" @click="reset">Rozpocznij ponownie</UButton>
    </template>
    <template v-else>
      <p class="text-muted text-sm">
        {{ emailChange ? 'Potwierdź zmianę kodami wysłanymi kolejno na obecny i nowy adres.' : 'Kod wyślemy na Twój adres e-mail.' }}
        Po zmianie zaloguj się ponownie na swoich urządzeniach.
      </p>
      <UFormField label="Obecne hasło">
        <UInput v-model="currentPassword" class="w-full" type="password" autocomplete="current-password" required />
      </UFormField>
      <UFormField v-if="emailChange" label="Nowy adres e-mail">
        <UInput v-model.trim="newEmail" type="email" class="w-full" maxlength="100" autocomplete="email" required />
      </UFormField>
      <template v-else>
        <UFormField label="Nowe hasło" help="Minimum 8 znaków, w tym mała i wielka litera oraz cyfra.">
          <UInput v-model="newPassword" class="w-full" type="password" autocomplete="new-password" required />
        </UFormField>
        <UFormField label="Powtórz nowe hasło">
          <UInput v-model="repeat" class="w-full" type="password" autocomplete="new-password" required />
        </UFormField>
      </template>
      <UButton type="submit" block :loading="busy" icon="i-lucide-mail">Wyślij kod</UButton>
    </template>
    <p v-if="error" role="alert" class="text-error text-sm">{{ error }}</p>
  </form>
</template>
