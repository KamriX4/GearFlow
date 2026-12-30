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
const message = ref('')
const registered = ref(false)
const verificationId = ref('')
const code = ref('')
watch(
  [form, code],
  () => {
    message.value = ''
  },
  { deep: true }
)
const registering = computed(() => props.register && !registered.value)
const verifying = computed(() => registering.value && !!verificationId.value)
const retryIn = ref(0)
let timer: number | undefined
onBeforeUnmount(() => window.clearInterval(timer))

function validationError() {
  if (form.firstName.trim().length < 2 || !/\p{L}/u.test(form.firstName))
    return 'Podaj poprawne imię.'
  if (form.lastName.trim().length < 2 || !/\p{L}/u.test(form.lastName))
    return 'Podaj poprawne nazwisko.'
  if (!/^(\+48 ?)?\d{3}[ -]?\d{3}[ -]?\d{3}$/.test(form.phone))
    return 'Podaj 9-cyfrowy numer telefonu.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
    return 'Podaj poprawny adres e-mail.'
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(form.password))
    return 'Hasło musi mieć co najmniej 8 znaków, małą i wielką literę oraz cyfrę.'
  if (new TextEncoder().encode(form.password).length > 72)
    return 'Hasło jest zbyt długie (maks. 72 bajty UTF-8).'
  if (form.password !== form.confirmPassword)
    return 'Hasła muszą być identyczne.'
  return ''
}

function edit() {
  verificationId.value = ''
  code.value = ''
  message.value = ''
}

async function submit(resend = false) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    if (registering.value && (!verificationId.value || resend)) {
      message.value = validationError()
      if (message.value) return
      const result = await api<{ verificationId: string }>('/Auth/register', {
        method: 'POST',
        body: form
      })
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
      window.clearInterval(timer)
    }
    await api('/Auth/login', {
      method: 'POST',
      body: { email: form.email, password: form.password }
    })
    await navigateTo('/konto', { replace: true })
  } catch (error) {
    const data = (
      error as {
        data?: { message?: string; errors?: Record<string, string[]> }
      }
    ).data
    message.value =
      data?.message ||
      Object.values(data?.errors ?? {}).flat()[0] ||
      ((error as { status?: number }).status === 429 &&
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
      <form class="space-y-4" @submit.prevent="submit()">
        <template v-if="verifying">
          <UFormField label="Kod z wiadomości e-mail" required>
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
              <UFormField label="Imię" required>
                <UInput
                  v-model.trim="form.firstName"
                  class="w-full"
                  autocomplete="given-name"
                  minlength="2"
                  maxlength="60"
                  required
                />
              </UFormField>
              <UFormField label="Nazwisko" required>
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
            <UFormField label="Telefon" help="Np. 500 600 700" required>
              <UInput
                v-model.trim="form.phone"
                class="w-full"
                type="tel"
                autocomplete="tel"
                required
              />
            </UFormField>
          </template>
          <UFormField label="Adres e-mail" required>
            <UInput
              v-model.trim="form.email"
              type="email"
              icon="i-lucide-mail"
              class="w-full"
              autocomplete="email"
              maxlength="100"
              required
            />
          </UFormField>
          <UFormField
            label="Hasło"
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
              :autocomplete="registering ? 'new-password' : 'current-password'"
              required
            />
          </UFormField>
          <UFormField v-if="registering" label="Powtórz hasło" required>
            <UInput
              v-model="form.confirmPassword"
              class="w-full"
              type="password"
              icon="i-lucide-lock"
              autocomplete="new-password"
              required
            />
          </UFormField>
        </fieldset>
        <UAlert
          v-if="message"
          role="alert"
          color="error"
          :title="registered ? 'Konto utworzone. Zaloguj się.' : message"
          :description="registered ? message : undefined"
        />
        <UButton
          type="submit"
          block
          size="lg"
          :loading="busy"
          trailing-icon="i-lucide-arrow-right"
        >
          {{
            verifying
              ? 'Potwierdź i utwórz konto'
              : registering
                ? 'Wyślij kod'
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
