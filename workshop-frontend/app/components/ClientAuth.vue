<script setup lang="ts">
const props = defineProps<{ register?: boolean }>()
const api = useClientApi()
const form = reactive({
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  password: '',
  confirmPassword: '',
  website: ''
})
const busy = ref(false)
const ready = ref(false)
onMounted(() => { ready.value = true })
const message = ref('')
const errorClass = 'rounded-md bg-error/10 px-3 py-1.5 text-sm text-error ring ring-error/25 ring-inset'
const registered = ref(false)
const verificationId = ref('')
const code = ref('')
const authForm = ref<HTMLFormElement>()
const attempted = ref(false)
const fields = ['firstName', 'lastName', 'phone', 'email', 'password', 'confirmPassword', 'code'] as const
type FieldErrors = Partial<Record<typeof fields[number], string>>
const serverErrors = ref<FieldErrors>({})
for (const field of fields) {
  watch(() => field === 'code' ? code.value : form[field], () => {
    message.value = ''
    if (serverErrors.value[field]) serverErrors.value[field] = undefined
  })
}
const registering = computed(() => props.register && !registered.value)
const verifying = computed(() => registering.value && !!verificationId.value)
const retryIn = ref(0)
let timer: number | undefined
onBeforeUnmount(() => window.clearInterval(timer))

const errors = computed<FieldErrors>(() => {
  if (!attempted.value) return {}
  const invalid = { ...serverErrors.value }
  if (verifying.value) {
    if (!/^\d{6}$/.test(code.value)) invalid.code = 'Wpisz 6-cyfrowy kod z wiadomości e-mail.'
    return invalid
  }
  if (!form.email) invalid.email = 'Podaj adres e-mail.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
    invalid.email = 'Podaj poprawny adres e-mail.'
  if (!form.password.trim()) invalid.password = 'Podaj hasło.'
  if (!registering.value) return invalid

  if (!form.firstName) invalid.firstName = 'Podaj imię.'
  else if (form.firstName.length < 2 || !/\p{L}/u.test(form.firstName))
    invalid.firstName = 'Imię musi mieć co najmniej 2 znaki i zawierać literę.'
  if (!form.lastName) invalid.lastName = 'Podaj nazwisko.'
  else if (form.lastName.length < 2 || !/\p{L}/u.test(form.lastName))
    invalid.lastName = 'Nazwisko musi mieć co najmniej 2 znaki i zawierać literę.'
  if (!form.phone) invalid.phone = 'Podaj numer telefonu.'
  else if (!/^(\+48 ?)?\d{3}[ -]?\d{3}[ -]?\d{3}$/.test(form.phone))
    invalid.phone = 'Podaj 9-cyfrowy numer telefonu.'
  if (form.password.trim()) {
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(form.password))
      invalid.password = 'Hasło musi mieć co najmniej 8 znaków, małą i wielką literę oraz cyfrę.'
    else if (new TextEncoder().encode(form.password).length > 72)
      invalid.password = 'Hasło jest zbyt długie (maks. 72 bajty UTF-8).'
  }
  if (!form.confirmPassword) invalid.confirmPassword = 'Powtórz hasło.'
  else if (form.password !== form.confirmPassword)
    invalid.confirmPassword = 'Hasła muszą być identyczne.'
  return invalid
})

async function focusFirstError() {
  await nextTick()
  const input = authForm.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')
  input?.focus({ preventScroll: true })
  input?.scrollIntoView({ block: 'center' })
}

function edit() {
  attempted.value = false
  serverErrors.value = {}
  verificationId.value = ''
  code.value = ''
  message.value = ''
}

async function submit(resend = false) {
  if (busy.value) return
  message.value = ''
  serverErrors.value = {}
  attempted.value = !resend
  if (Object.values(errors.value).some(Boolean)) return focusFirstError()
  busy.value = true
  try {
    if (registering.value && (!verificationId.value || resend)) {
      const result = await api<{ verificationId: string }>('/Auth/register', {
        method: 'POST',
        body: form
      })
      attempted.value = false
      verificationId.value = result.verificationId
      code.value = ''
      retryIn.value = 60
      window.clearInterval(timer)
      timer = window.setInterval(() => {
        if (--retryIn.value <= 0) window.clearInterval(timer)
      }, 1000)
      return
    }
    if (verifying.value) {
      await api('/Auth/register/confirm', {
        method: 'POST',
        body: {
          email: form.email,
          verificationId: verificationId.value,
          code: code.value
        }
      })
      registered.value = true
      attempted.value = false
      window.clearInterval(timer)
    }
    await api('/Auth/login', {
      method: 'POST',
      body: { email: form.email, password: form.password }
    })
    const inbox = await api<OrderInbox>('/Orders/inbox')
    await navigateTo(inbox.role === 'Advisor' ? '/panel' : '/konto', { replace: true })
  } catch (error) {
    const { data, status } = error as {
      status?: number
      data?: { message?: string; errors?: Record<string, string[]> }
    }
    if (attempted.value) {
      for (const [key, messages] of Object.entries(data?.errors ?? {})) {
        const field = fields.find(name => name.toLowerCase() === key.toLowerCase())
        if (field && messages[0]) serverErrors.value[field] = messages[0]
      }
      if (verifying.value && status === 400 && data?.message)
        serverErrors.value.code = data.message
      if (Object.keys(serverErrors.value).length) return focusFirstError()
    }
    message.value =
      data?.message ||
      Object.values(data?.errors ?? {}).flat()[0] ||
      (status === 429 &&
        'Zbyt wiele prób. Spróbuj ponownie za kilka minut.') ||
      'Nie udało się połączyć z serwerem. Spróbuj ponownie.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md px-4 py-10 sm:py-16">
    <div class="mb-6 space-y-2">
      <p class="text-primary flex items-center gap-2 text-sm font-semibold">
        <UIcon name="i-lucide-user-round" /> Strefa Klienta
      </p>
      <h1 class="text-3xl font-bold tracking-tight">
        {{
          verifying
            ? 'Potwierdź adres e-mail'
            : registering
              ? 'Załóż konto'
              : 'Zaloguj się'
        }}
      </h1>
      <p v-if="verifying" class="text-muted text-sm wrap-anywhere">
        Wysłaliśmy kod na <strong>{{ form.email }}</strong>. Wpisz go w ciągu 10
        minut. Masz 5 prób.
      </p>
      <p v-else class="text-muted text-sm">
        Zapisuj pojazdy, sprawdzaj decyzje warsztatu i przeglądaj historię
        zleceń.
      </p>
    </div>
    <UCard>
      <form ref="authForm" novalidate class="space-y-4" @submit.prevent="submit()">
        <template v-if="verifying">
          <UFormField label="Kod z wiadomości e-mail" required :error="errors.code">
            <UInput
              v-model.trim="code"
              class="w-full"
              size="xl"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              pattern="[0-9]{6}"
              placeholder="6 cyfr"
              required
            />
          </UFormField>
        </template>
        <fieldset v-else class="space-y-4" :disabled="busy">
          <template v-if="registering">
            <input
              v-model="form.website"
              type="text"
              name="website"
              tabindex="-1"
              aria-hidden="true"
              autocomplete="off"
              class="absolute -left-[10000px] size-px"
            />
            <div class="grid grid-cols-2 gap-3">
              <UFormField label="Imię" required :error="errors.firstName">
                <UInput
                  v-model.trim="form.firstName"
                  class="w-full"
                  autocomplete="given-name"
                  minlength="2"
                  maxlength="60"
                  required
                />
              </UFormField>
              <UFormField label="Nazwisko" required :error="errors.lastName">
                <UInput
                  v-model.trim="form.lastName"
                  class="w-full"
                  autocomplete="family-name"
                  minlength="2"
                  maxlength="60"
                  required
                />
              </UFormField>
            </div>
            <UFormField label="Telefon" help="Np. 500 600 700" required :error="errors.phone">
              <UInput
                v-model.trim="form.phone"
                class="w-full"
                type="tel"
                autocomplete="tel"
                required
              />
            </UFormField>
          </template>
          <UFormField label="Adres e-mail" required :error="errors.email">
            <UInput
              v-model.trim="form.email"
              type="email"
              icon="i-lucide-mail"
              placeholder=" "
              class="w-full"
              autocomplete="email"
              maxlength="100"
              required
            />
          </UFormField>
          <UFormField
            label="Hasło"
            :error="errors.password"
            required
            :help="
              registering
                ? 'Minimum 8 znaków, w tym mała i wielka litera oraz cyfra.'
                : undefined
            "
          >
            <UInput
              v-model="form.password"
              class="w-full"
              type="password"
              icon="i-lucide-lock"
              placeholder=" "
              :autocomplete="registering ? 'new-password' : 'current-password'"
              required
            />
          </UFormField>
          <UFormField
            v-if="registering"
            label="Powtórz hasło"
            required
            :error="errors.confirmPassword"
            :ui="{ error: errorClass }"
          >
            <UInput
              v-model="form.confirmPassword"
              class="w-full"
              type="password"
              icon="i-lucide-lock"
              placeholder=" "
              autocomplete="new-password"
              required
            />
          </UFormField>
        </fieldset>
        <p v-if="message" role="alert" :class="errorClass">
          <strong v-if="registered" class="block">Konto utworzone. Zaloguj się.</strong>
          {{ message }}
        </p>
        <UButton
          type="submit"
          :disabled="!ready"
          block
          size="lg"
          :loading="busy"
          class="relative px-10"
          :ui="{ trailingIcon: 'absolute end-3', leadingIcon: 'absolute start-3' }"
          trailing-icon="i-lucide-arrow-right"
        >
          {{
            verifying
              ? 'Potwierdź i utwórz konto'
              : registering
                ? 'Zarejestruj się'
                : 'Zaloguj się'
          }}
        </UButton>
        <div v-if="verifying" class="flex flex-wrap justify-between gap-2">
          <UButton
            type="button"
            variant="link"
            color="neutral"
            :disabled="busy"
            @click="edit"
            >Popraw dane</UButton
          >
          <UButton
            type="button"
            variant="link"
            :disabled="busy || retryIn > 0"
            @click="submit(true)"
          >
            {{
              retryIn
                ? 'Wyślij ponownie za ' + retryIn + ' s'
                : 'Wyślij ponownie'
            }}
          </UButton>
        </div>
      </form>
    </UCard>
    <p v-if="!registered" class="mt-5 text-center text-sm">
      {{ register ? 'Masz już konto?' : 'Nie masz jeszcze konta?' }}
      <NuxtLink
        class="text-primary font-semibold hover:underline"
        :to="register ? '/logowanie' : '/rejestracja'"
      >
        {{ register ? 'Zaloguj się' : 'Załóż konto' }}
      </NuxtLink>
    </p>
  </div>
</template>

<style scoped>
form :deep(input:is([type='email'], [type='password']):is(:focus, :not(:placeholder-shown))) {
  padding-inline-start: 0.75rem;
}

form :deep(input:is(:focus, :not(:placeholder-shown)) + [data-slot='leading']) {
  display: none;
}

form :deep(input[aria-invalid='true']) {
  border-color: var(--ui-error) !important;
  --tw-ring-color: color-mix(in srgb, var(--ui-error) 10%, transparent) !important;
}
</style>
