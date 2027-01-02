<script setup lang="ts">
import BookingTerm from '~/components/BookingTerm.vue'

definePageMeta({
  key: (route) => route.query.ponow === '1' ? 'retry' : String(route.query.pojazd ?? 'new')
})
useSeoMeta({
  title: 'Umów wizytę w serwisie | GearFlow'
})

const {
  isRetry,
  retryReady,
  retryPhone,
  retryPhoneError,
  retryProblem,
  retryBusy,
  restoreBooking,
  profile,
  profilePending,
  profileError,
  savedVehicle,
  allServiceCategories,
  categoriesPending,
  fuelOptions,
  transmissionOptions,
  availableSlots,
  selectedCategoryIds,
  selectedCategoriesList,
  faultDescription,
  brand,
  model,
  year,
  fuelType,
  transmissionType,
  licensePlate,
  vin,
  minDate,
  selectedDate,
  selectedTime,
  dropOffInLocker,
  isWeekend,
  effectiveBookingDate,
  isDayFull,
  remainingDaily,
  fullSlots,
  loadingSlots,
  availabilityError,
  retryAvailability,
  isLockerAvailable,
  guestName,
  contactPhone,
  guestEmail,
  errors: validationErrors,
  invalidFields,
  toggleCategory,
  selectSlot,
  toggleLocker,
  isSubmitting,
  submitError,
  firstFreeSlot,
  submitBooking
} = useBookingForm()

type BookingField = keyof typeof validationErrors.value
const attempted = ref(false)
const errors = computed<Partial<typeof validationErrors.value>>(() =>
  attempted.value ? validationErrors.value : {}
)

function fieldAttrs(field: BookingField) {
  return {
    id: `booking-${field}`,
    'aria-invalid': Boolean(errors.value[field]),
    'aria-describedby': errors.value[field] ? `error-${field}` : undefined
  }
}

function focusField(field: BookingField) {
  const target = document.getElementById(`booking-${field}`)
  if (!target) return

  const control = target.querySelector<HTMLElement>('button:enabled') ?? target
  control.focus({ preventScroll: true })
  target.scrollIntoView({
    block: 'center',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth'
  })
}

async function handleSubmit() {
  attempted.value = true
  const firstError = invalidFields.value[0]
  if (firstError) {
    await nextTick()
    focusField(firstError)
    return
  }
  const token = await submitBooking()
  if (!token) return

  newBookingToken.value = token
  const path = statusPath(token)
  try {
    await navigateTo(path, { replace: true })
  } catch {
    // Zapis się udał. W razie błędu routera otwórz status bez ponownego POST.
    window.location.replace(path)
  }
}

const newBookingToken = useNewBookingToken()
const categoriesReady = ref(false)
onMounted(() => {
  categoriesReady.value = true
})

if (isRetry) {
  watch(
    () => retryReady.value && !categoriesPending.value,
    () => focusField('date'),
    { once: true, flush: 'post' }
  )
}
</script>

<template>
  <div class="pt-6 pb-8 sm:pt-8 sm:pb-12">
    <div class="site-width">
      <!-- Nagłówek -->
      <div class="mb-8">
        <UButton
          :to="profile ? '/konto' : '/'"
          :class="{ invisible: profilePending }"
          variant="ghost"
          color="neutral"
          icon="i-lucide-arrow-left"
          size="sm"
          class="mb-3"
        >
          {{ profile ? 'Powrót do Strefy Klienta' : 'Powrót na stronę główną' }}
        </UButton>
        <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Rezerwacja wizyty w serwisie
        </h1>
        <p class="mt-1 text-sm text-(--ui-text-muted)">
          Warsztat czynny Pn–Pt w godzinach 8:00 – 16:00. Wycenę otrzymasz po
          wstępnej diagnostyce.
        </p>
      </div>

      <UCard v-if="!retryReady" class="mx-auto max-w-lg">
        <p v-if="!retryProblem" role="status">Wczytuję dane zgłoszenia…</p>
        <div v-else class="space-y-4">
          <form
            v-if="retryProblem === 'phone'"
            class="space-y-4"
            @submit.prevent="restoreBooking"
          >
            <p>Aby wczytać dane zgłoszenia, podaj numer telefonu z rezerwacji.</p>
            <UFormField label="Telefon z rezerwacji" required>
              <UInput
                v-model="retryPhone"
                type="tel"
                autocomplete="tel"
                required
                maxlength="40"
                class="w-full"
                @input="retryPhoneError = false"
              />
            </UFormField>
            <p v-if="retryPhoneError" role="alert" class="text-error text-sm">
              Numer nie zgadza się z podanym w zgłoszeniu.
            </p>
            <UButton type="submit" :loading="retryBusy">Wczytaj dane</UButton>
          </form>
          <template v-else-if="retryProblem === 'account'">
            <p>Zaloguj się na konto, z którego wysłano zgłoszenie, i otwórz rezerwację w panelu.</p>
            <UButton to="/konto">Przejdź do konta</UButton>
          </template>
          <p v-else-if="retryProblem === 'unavailable'" role="alert">
            Nie można już użyć tego zgłoszenia. Sprawdź jego aktualny status.
          </p>
          <template v-else>
            <p role="alert">Nie udało się wczytać danych. Spróbuj ponownie za chwilę.</p>
            <UButton :loading="retryBusy" @click="restoreBooking">Spróbuj ponownie</UButton>
          </template>
          <UButton to="/rezerwacja" variant="link" color="neutral">
            Wypełnij nowy formularz
          </UButton>
        </div>
      </UCard>

      <!-- FORMULARZ + PODSUMOWANIE -->
      <div v-else class="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <!-- LEWA KOLUMNA (2/3): KROKI -->
        <div class="space-y-6 lg:col-span-2">
          <!-- KROK 1: ZAKRES USŁUGI -->
          <UCard>
            <template #header>
              <div class="flex items-center gap-2.5">
                <span
                  class="bg-primary flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-(--ui-text-inverted)"
                >
                  1
                </span>
                <h2 class="text-base font-bold">
                  Wybierz obszar usługi i opisz usterkę
                </h2>
              </div>
            </template>

            <div
              v-if="categoriesPending || !categoriesReady"
              class="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
            >
              <USkeleton v-for="i in 9" :key="i" class="h-12 rounded-lg" />
            </div>

            <div
              v-else
              v-bind="fieldAttrs('categories')"
              role="group"
              aria-label="Obszar usługi"
              tabindex="-1"
              class="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
            >
              <button
                v-for="cat in allServiceCategories"
                :key="cat.id"
                type="button"
                class="flex cursor-pointer items-center gap-2.5 rounded-lg border border-(--ui-border) bg-(--ui-bg) p-3 text-left text-xs font-semibold transition"
                :class="
                  selectedCategoryIds.includes(cat.id)
                    ? 'border-primary! ring-primary/10 ring-1'
                    : 'hover:bg-(--ui-bg-muted)'
                "
                @click="toggleCategory(cat.id)"
              >
                <UIcon :name="cat.icon" class="h-4 w-4 shrink-0" />
                <span class="line-clamp-2">{{ cat.title }}</span>
              </button>
            </div>
            <p
              v-if="errors.categories"
              id="error-categories"
              class="mt-2 text-xs font-medium text-error"
            >
              {{ errors.categories }}
            </p>

            <div class="mt-5">
              <label for="booking-faultDescription" class="mb-1.5 block text-xs font-semibold">
                Opis objawów / zakres prac <span class="text-error">*</span>
              </label>
              <UTextarea
                v-bind="fieldAttrs('faultDescription')"
                v-model="faultDescription"
                :rows="3"
                variant="none"
                :ui="{
                  base: errors.faultDescription
                    ? 'rounded-lg border border-error bg-(--ui-bg) transition focus:border-error! focus:ring-1! focus:ring-error/20!'
                    : 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
                }"
                placeholder="Opisz krótko co się dzieje z autem (np. stuki w przednim zawieszeniu na nierównościach, wymiana oleju + komplet filtrów)..."
                class="w-full"
              />
              <p
                v-if="errors.faultDescription"
                id="error-faultDescription"
                class="mt-1.5 text-xs font-medium text-error"
              >
                {{ errors.faultDescription }}
              </p>
            </div>
          </UCard>

          <!-- KROK 2: DANE POJAZDU -->
          <UCard>
            <template #header>
              <div class="flex items-center gap-2.5">
                <span
                  class="bg-primary flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-(--ui-text-inverted)"
                >
                  2
                </span>
                <h2 class="text-base font-bold">Dane pojazdu</h2>
              </div>
            </template>

            <div
              v-if="profile?.vehicles.length"
              class="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>{{
                savedVehicle
                  ? 'Pojazd z Twojego konta'
                  : 'Nowy pojazd zapiszemy na Twoim koncie.'
              }}</span>
              <UButton to="/konto" size="sm" variant="outline" color="neutral"
                >Wybierz z konta</UButton
              >
            </div>
            <fieldset
              :disabled="!!savedVehicle || profilePending"
              class="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div>
                <label for="booking-brand" class="mb-1.5 block text-xs font-semibold">
                  Marka <span class="text-error">*</span>
                </label>
                <UInput
                  v-bind="fieldAttrs('brand')"
                  v-model="brand"
                  placeholder="np. Audi"
                  :color="errors.brand ? 'error' : undefined"
                  class="w-full"
                />
                <p
                  v-if="errors.brand"
                  id="error-brand"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.brand }}
                </p>
              </div>

              <div>
                <label for="booking-model" class="mb-1.5 block text-xs font-semibold">
                  Model <span class="text-error">*</span>
                </label>
                <UInput
                  v-bind="fieldAttrs('model')"
                  v-model="model"
                  placeholder="np. Q3 2.0 TDI"
                  :color="errors.model ? 'error' : undefined"
                  class="w-full"
                />
                <p
                  v-if="errors.model"
                  id="error-model"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.model }}
                </p>
              </div>

              <div>
                <label for="booking-year" class="mb-1.5 block text-xs font-semibold">
                  Rok produkcji
                </label>
                <UInput
                  v-bind="fieldAttrs('year')"
                  v-model.number="year"
                  type="number"
                  placeholder="np. 2014"
                  :color="errors.year ? 'error' : undefined"
                  class="w-full"
                />
                <p
                  v-if="errors.year"
                  id="error-year"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.year }}
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Numer rejestracyjny
                </label>
                <UInput
                  v-model="licensePlate"
                  placeholder="np. GKA 12345"
                  class="w-full uppercase"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Rodzaj paliwa
                </label>
                <USelect
                  v-model="fuelType"
                  :disabled="!!savedVehicle"
                  :items="fuelOptions"
                  placeholder="Wybierz paliwo"
                  class="w-full"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Skrzynia biegów
                </label>
                <USelect
                  v-model="transmissionType"
                  :disabled="!!savedVehicle"
                  :items="transmissionOptions"
                  placeholder="Wybierz skrzynię"
                  class="w-full"
                />
              </div>

              <div class="sm:col-span-2">
                <label for="booking-vin" class="mb-1.5 block text-xs font-semibold">
                  Numer VIN (opcjonalnie – przyspiesza wycenę części)
                </label>
                <UInput
                  v-bind="fieldAttrs('vin')"
                  v-model="vin"
                  maxlength="17"
                  placeholder="17 znaków (np. WAUZZZ...)"
                  :color="errors.vin ? 'error' : undefined"
                  class="w-full font-mono uppercase"
                />
                <p
                  v-if="errors.vin"
                  id="error-vin"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.vin }}
                </p>
              </div>
            </fieldset>
          </UCard>

          <!-- KROK 3: TERMIN WIZYTY -->
          <UCard>
            <template #header>
              <div class="flex items-center justify-between gap-2.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="bg-primary flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-(--ui-text-inverted)"
                  >
                    3
                  </span>
                  <h2 class="text-base font-bold">
                    Wybierz dzień i godzinę przyjęcia
                  </h2>
                </div>

                <UBadge
                  v-if="selectedDate && !loadingSlots && !availabilityError"
                  :color="isDayFull ? 'error' : 'primary'"
                  variant="subtle"
                >
                  {{
                    isDayFull
                      ? 'Brak wolnych miejsc'
                      : dropOffInLocker
                        ? `Wolne miejsca (${bookingDate(effectiveBookingDate)}): ${remainingDaily}`
                        : `Wolne miejsca: ${remainingDaily}`
                  }}
                </UBadge>
              </div>
            </template>

            <p v-if="isRetry && !selectedDate" class="text-muted mb-4 text-sm">
              Dane z poprzedniego zgłoszenia są już wpisane. Wybierz nowy termin.
            </p>
            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label for="booking-date" class="mb-1.5 block text-xs font-semibold">
                  Planowany dzień dostarczenia auta
                  <span class="text-error">*</span>
                </label>
                <UInput
                  v-bind="fieldAttrs('date')"
                  v-model="selectedDate"
                  type="date"
                  :min="minDate"
                  variant="none"
                  :ui="{
                    base: 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
                  }"
                  class="w-full"
                />
                <p
                  v-if="errors.date"
                  id="error-date"
                  class="mt-1.5 text-xs font-medium text-error"
                >
                  {{ errors.date }}
                </p>
                <p
                  v-else-if="dropOffInLocker"
                  class="mt-1.5 text-xs text-(--ui-text-muted)"
                >
                  <template v-if="isWeekend">
                    W weekend warsztat jest zamknięty. Auto możesz zostawić na
                    placu, a kluczyki wrzucić do skrytki przy biurze.
                  </template>
                  <template v-else-if="selectedTime && !isDayFull && !loadingSlots">
                    Planowane przyjęcie auta do serwisu
                    <strong>{{ bookingDate(effectiveBookingDate) }}, godz. {{ selectedTime }}</strong>.
                  </template>
                </p>
                <p v-else class="mt-1.5 text-[11px] text-(--ui-text-muted)">
                  Przyjęcie auta i krótkie omówienie usterki z doradcą trwa ok.
                  30 min.
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  {{
                    isWeekend
                      ? 'Forma dostarczenia w weekend'
                      : 'Godzina przyjazdu'
                  }}
                  <span class="text-error">*</span>
                </label>

                <p v-if="!selectedDate" class="text-muted text-sm">
                  Wybierz dzień, aby zobaczyć wolne godziny.
                </p>
                <p v-else-if="loadingSlots" role="status">Sprawdzam dostępność…</p>
                <div v-else-if="availabilityError" role="alert">
                  Nie udało się sprawdzić dostępności.
                  <UButton type="button" @click="retryAvailability"
                    >Spróbuj ponownie</UButton
                  >
                </div>

                <div
                  v-else-if="selectedDate"
                  v-bind="fieldAttrs('time')"
                  role="group"
                  aria-label="Godzina przyjazdu lub skrytka"
                  tabindex="-1"
                  class="space-y-3"
                >
                  <div v-if="!isWeekend" class="grid grid-cols-3 gap-2">
                    <button
                      v-for="slot in availableSlots"
                      :key="slot"
                      type="button"
                      :disabled="fullSlots.includes(slot) || loadingSlots"
                      :aria-pressed="selectedTime === slot && !dropOffInLocker"
                      class="cursor-pointer rounded-lg border border-(--ui-border) bg-(--ui-bg) py-2.5 text-center text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
                      :class="
                        selectedTime === slot && !dropOffInLocker
                          ? 'border-primary! ring-primary/10 ring-1'
                          : 'hover:bg-(--ui-bg-muted)'
                      "
                      @click="selectSlot(slot)"
                    >
                      {{ slot }}
                    </button>
                  </div>

                  <button
                    v-if="isLockerAvailable || dropOffInLocker"
                    type="button"
                    :aria-pressed="dropOffInLocker"
                    class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-(--ui-border) bg-(--ui-bg) px-3 py-2.5 text-left text-xs font-medium transition"
                    :class="
                      dropOffInLocker
                        ? 'border-primary! ring-primary/10 ring-1'
                        : 'text-(--ui-text-muted) hover:bg-(--ui-bg-muted)'
                    "
                    @click="toggleLocker"
                  >
                    <UIcon name="i-lucide-key-round" class="h-4 w-4 shrink-0" />
                    <span v-if="isWeekend">
                      Skrytka na kluczyki przy biurze
                      <template v-if="selectedTime || firstFreeSlot">
                        (przyjęcie {{ bookingDate(effectiveBookingDate) }},
                        godz. {{ selectedTime || firstFreeSlot }})
                      </template>
                    </span>
                    <span v-else>
                      Zostawię auto poza godzinami pracy, a kluczyki wrzucę do
                      skrytki przy biurze (przyjęcie w kolejny dzień roboczy)
                    </span>
                  </button>

                  <p v-if="isDayFull" class="text-xs text-(--ui-text-muted)">
                    Brak dostępnych terminów dla wybranej daty.
                  </p>

                  <p
                    v-if="errors.time"
                    id="error-time"
                    class="text-xs font-medium text-error"
                  >
                    {{ errors.time }}
                  </p>
                </div>
              </div>
            </div>
          </UCard>

          <!-- KROK 4: DANE KONTAKTOWE -->
          <UCard>
            <template #header>
              <div class="flex items-center gap-2.5">
                <span
                  class="bg-primary flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-(--ui-text-inverted)"
                >
                  4
                </span>
                <h2 class="text-base font-bold">Dane kontaktowe</h2>
              </div>
            </template>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label for="booking-guestName" class="mb-1.5 block text-xs font-semibold">
                  Imię i nazwisko <span class="text-error">*</span>
                </label>
                <UInput
                  v-bind="fieldAttrs('guestName')"
                  v-model="guestName"
                  :readonly="!!profile || profilePending"
                  placeholder="Jan Kowalski"
                  :color="errors.guestName ? 'error' : undefined"
                  class="w-full"
                />
                <p
                  v-if="errors.guestName"
                  id="error-guestName"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.guestName }}
                </p>
              </div>

              <div>
                <label for="booking-contactPhone" class="mb-1.5 block text-xs font-semibold">
                  Telefon kontaktowy <span class="text-error">*</span>
                </label>
                <UInput
                  v-bind="fieldAttrs('contactPhone')"
                  v-model="contactPhone"
                  type="tel"
                  placeholder="500 600 700"
                  :color="errors.contactPhone ? 'error' : undefined"
                  class="w-full"
                />
                <p
                  v-if="errors.contactPhone"
                  id="error-contactPhone"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.contactPhone }}
                </p>
              </div>

              <div>
                <label for="booking-guestEmail" class="mb-1.5 block text-xs font-semibold">
                  Adres e-mail
                </label>
                <UInput
                  v-bind="fieldAttrs('guestEmail')"
                  v-model="guestEmail"
                  :readonly="!!profile || profilePending"
                  type="email"
                  placeholder="jan@example.pl"
                  :color="errors.guestEmail ? 'error' : undefined"
                  class="w-full"
                />
                <p
                  v-if="errors.guestEmail"
                  id="error-guestEmail"
                  class="mt-1 text-xs font-medium text-error"
                >
                  {{ errors.guestEmail }}
                </p>
              </div>
            </div>
          </UCard>
        </div>

        <!-- PRAWA KOLUMNA (1/3): STICKY PODSUMOWANIE -->
        <div class="lg:col-span-1">
          <div class="sticky top-24">
            <UCard>
              <template #header>
                <h3 class="text-base font-bold">Podsumowanie wizyty</h3>
              </template>

              <div class="space-y-4 text-sm">
                <div>
                  <p
                    class="text-xs font-semibold text-(--ui-text-muted) uppercase"
                  >
                    Wybrane obszary ({{ selectedCategoriesList.length }})
                  </p>
                  <div
                    v-if="selectedCategoriesList.length"
                    class="mt-1.5 flex flex-wrap gap-1.5"
                  >
                    <UBadge
                      v-for="cat in selectedCategoriesList"
                      :key="cat.id"
                      color="primary"
                      variant="subtle"
                    >
                      {{ cat.title }}
                    </UBadge>
                  </div>
                  <p v-else class="mt-1 text-xs text-(--ui-text-muted)">
                    Nie wybrano jeszcze kategorii
                  </p>
                </div>

                <USeparator />

                <div>
                  <p
                    class="text-xs font-semibold text-(--ui-text-muted) uppercase"
                  >
                    Pojazd
                  </p>
                  <p class="mt-1 font-semibold">
                    {{
                      brand || model
                        ? `${brand} ${model} ${year ? `(${year})` : ''}`
                        : 'Nie podano pojazdu'
                    }}
                  </p>
                  <p v-if="licensePlate" class="text-xs text-(--ui-text-muted)">
                    Nr rej.: {{ licensePlate.toUpperCase() }}
                  </p>
                </div>

                <USeparator />

                <BookingTerm
                  :drop-off-date="dropOffInLocker ? selectedDate : undefined"
                  :preferred-date="
                    selectedDate && selectedTime && !isDayFull && !loadingSlots
                      ? `${effectiveBookingDate}T${selectedTime}`
                      : undefined
                  "
                />

                <!-- Lista brakujących pól widoczna w podsumowaniu -->
                <div
                  v-if="attempted && invalidFields.length"
                  role="alert"
                  class="rounded-lg bg-error/10 p-3 text-xs text-error ring ring-inset ring-error/25"
                >
                  <p class="mb-1 font-semibold">
                    Aby wysłać formularz, uzupełnij:
                  </p>
                  <ul class="list-disc space-y-0.5 pl-4">
                    <li v-for="field in invalidFields" :key="field">
                      <button
                        type="button"
                        class="cursor-pointer py-0.5 text-left underline-offset-2 hover:underline focus-visible:underline"
                        :aria-controls="`booking-${field}`"
                        @click="focusField(field)"
                      >
                        {{ errors[field] }}
                      </button>
                    </li>
                  </ul>
                </div>

                <UAlert
                  v-if="submitError"
                  color="error"
                  variant="subtle"
                  icon="i-lucide-alert-circle"
                  :description="submitError"
                />

                <UAlert
                  v-if="profileError"
                  color="warning"
                  :title="profileError"
                >
                  <template #actions>
                    <UButton to="/konto">Przejdź do Strefy Klienta</UButton>
                  </template>
                </UAlert>
                <UButton
                  block
                  size="lg"
                  color="primary"
                  icon="i-lucide-send"
                  :loading="isSubmitting"
                  :disabled="
                    loadingSlots ||
                    availabilityError ||
                    isDayFull ||
                    profilePending ||
                    !!profileError
                  "
                  class="cursor-pointer font-semibold text-(--ui-text-inverted)"
                  @click="handleSubmit"
                >
                  Wyślij zgłoszenie
                </UButton>

                <p class="text-center text-[11px] text-(--ui-text-muted)">
                  Termin wymaga potwierdzenia przez warsztat. Płatność po
                  akceptacji kosztorysu i wykonaniu usługi.
                </p>
              </div>
            </UCard>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
