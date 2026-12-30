<script setup lang="ts">
definePageMeta({ key: (route) => String(route.query.pojazd ?? 'new') })
useSeoMeta({
  title: 'Umów wizytę w serwisie | GearFlow'
})

const {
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
  touched,
  errors,
  validationMessages,
  isFormValid,
  shouldShowError,
  toggleCategory,
  selectSlot,
  toggleLocker,
  isSubmitting,
  submitError,
  createdBooking,
  firstFreeSlot,
  submitBooking
} = useBookingForm()

const link = computed(() =>
  createdBooking.value
    ? new URL(
        statusPath(createdBooking.value.trackingToken),
        window.location.origin
      ).href
    : ''
)
const copied = ref(false)
const copyFailed = ref(false)
async function copyLink() {
  try {
    await navigator.clipboard.writeText(link.value)
    copied.value = true
    copyFailed.value = false
  } catch {
    copyFailed.value = true
  }
}

const categoriesReady = ref(false)
onMounted(() => {
  categoriesReady.value = true
})
</script>

<template>
  <div class="bg-(--ui-bg-muted) pt-6 pb-8 sm:pt-8 sm:pb-12">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <!-- Nagłówek -->
      <div v-if="!createdBooking" class="mb-8">
        <UButton
          to="/"
          variant="ghost"
          color="neutral"
          icon="i-lucide-arrow-left"
          size="sm"
          class="mb-3"
        >
          Powrót na stronę główną
        </UButton>
        <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Rezerwacja wizyty w serwisie
        </h1>
        <p class="mt-1 text-sm text-(--ui-text-muted)">
          Warsztat czynny Pn–Pt w godzinach 8:00 – 16:00. Wycenę otrzymasz po
          wstępnej diagnostyce.
        </p>
      </div>

      <!-- EKRAN POTWIERDZENIA PO WYSŁANIU -->
      <UCard
        v-if="createdBooking"
        class="mx-auto max-w-xl p-4 text-center sm:p-6"
      >
        <div
          class="text-primary bg-primary/10 mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
        >
          <UIcon name="i-lucide-check" class="h-8 w-8" />
        </div>
        <h1 class="text-2xl font-extrabold">Zgłoszenie przyjęte!</h1>
        <p class="mt-2 text-sm text-(--ui-text-muted)">
          Czekamy na decyzję warsztatu. Termin wymaga jeszcze potwierdzenia.
        </p>

        <div
          class="mt-6 rounded-lg border border-(--ui-border) bg-(--ui-bg-elevated) p-4 text-left text-sm"
        >
          <div class="flex justify-between py-1">
            <span class="text-(--ui-text-muted)">Pojazd:</span>
            <span class="ml-3 text-right font-semibold wrap-anywhere">
              {{ brand }} {{ model }}
            </span>
          </div>
          <div class="flex justify-between py-1">
            <span class="text-(--ui-text-muted)">Termin:</span>
            <span class="font-semibold">
              {{ visitTime(createdBooking.preferredDate) }}
            </span>
          </div>
          <div class="flex justify-between py-1">
            <span class="text-(--ui-text-muted)">Telefon:</span>
            <span class="font-semibold">{{ contactPhone }}</span>
          </div>
        </div>

        <div class="mt-6 space-y-3">
          <UButton
            block
            size="lg"
            :to="statusPath(createdBooking.trackingToken)"
            icon="i-lucide-calendar-clock"
          >
            Sprawdź status rezerwacji
          </UButton>
          <p class="text-muted text-sm">
            Zachowaj prywatny link. Każdy, kto go ma, może sprawdzić termin i
            decyzję warsztatu.
          </p>
          <div class="flex items-center gap-2">
            <UInput
              :model-value="link"
              readonly
              aria-label="Prywatny link do rezerwacji"
              class="min-w-0 flex-1"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <UButton
              color="neutral"
              variant="outline"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copyLink"
            >
              {{ copied ? 'Skopiowano' : 'Kopiuj link' }}
            </UButton>
          </div>
          <p v-if="copyFailed" role="alert" class="text-sm">
            Zaznacz i skopiuj link z pola powyżej.
          </p>
        </div>
        <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <UButton to="/" color="neutral" variant="ghost">
            Wróć na stronę główną
          </UButton>
          <UButton v-if="profile" to="/konto" color="neutral" variant="outline">
            Przejdź do Strefy Klienta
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

            <div v-else class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
              v-if="shouldShowError('categories')"
              class="mt-2 text-xs font-medium text-red-500"
            >
              {{ errors.categories }}
            </p>

            <div class="mt-5">
              <label class="mb-1.5 block text-xs font-semibold">
                Opis objawów / zakres prac <span class="text-primary">*</span>
              </label>
              <UTextarea
                v-model="faultDescription"
                :rows="3"
                variant="none"
                :ui="{
                  base: shouldShowError('faultDescription')
                    ? 'rounded-lg border border-red-500 bg-(--ui-bg) transition focus:border-red-500! focus:ring-1! focus:ring-red-500/20!'
                    : 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
                }"
                placeholder="Opisz krótko co się dzieje z autem (np. stuki w przednim zawieszeniu na nierównościach, wymiana oleju + komplet filtrów)..."
                class="w-full"
                @blur="touched.faultDescription = true"
              />
              <p
                v-if="shouldShowError('faultDescription')"
                class="mt-1.5 text-xs font-medium text-red-500"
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
                <label class="mb-1.5 block text-xs font-semibold">
                  Marka <span class="text-primary">*</span>
                </label>
                <UInput
                  v-model="brand"
                  placeholder="np. Audi"
                  :color="shouldShowError('brand') ? 'error' : undefined"
                  class="w-full"
                  @blur="touched.brand = true"
                />
                <p
                  v-if="shouldShowError('brand')"
                  class="mt-1 text-xs font-medium text-red-500"
                >
                  {{ errors.brand }}
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Model <span class="text-primary">*</span>
                </label>
                <UInput
                  v-model="model"
                  placeholder="np. Q3 2.0 TDI"
                  :color="shouldShowError('model') ? 'error' : undefined"
                  class="w-full"
                  @blur="touched.model = true"
                />
                <p
                  v-if="shouldShowError('model')"
                  class="mt-1 text-xs font-medium text-red-500"
                >
                  {{ errors.model }}
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Rok produkcji
                </label>
                <UInput
                  v-model.number="year"
                  type="number"
                  placeholder="np. 2014"
                  :color="shouldShowError('year') ? 'error' : undefined"
                  class="w-full"
                  @blur="touched.year = true"
                />
                <p
                  v-if="shouldShowError('year')"
                  class="mt-1 text-xs font-medium text-red-500"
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
                <label class="mb-1.5 block text-xs font-semibold">
                  Numer VIN (opcjonalnie – przyspiesza wycenę części)
                </label>
                <UInput
                  v-model="vin"
                  maxlength="17"
                  placeholder="17 znaków (np. WAUZZZ...)"
                  :color="shouldShowError('vin') ? 'error' : undefined"
                  class="w-full font-mono uppercase"
                  @blur="touched.vin = true"
                />
                <p
                  v-if="shouldShowError('vin')"
                  class="mt-1 text-xs font-medium text-red-500"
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
                        ? `Wolne miejsca (${effectiveBookingDate}): ${remainingDaily}`
                        : `Wolne miejsca: ${remainingDaily}`
                  }}
                </UBadge>
              </div>
            </template>

            <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Planowany dzień dostarczenia auta
                  <span class="text-primary">*</span>
                </label>
                <UInput
                  v-model="selectedDate"
                  type="date"
                  aria-label="Planowany dzień dostarczenia auta"
                  :min="minDate"
                  variant="none"
                  :ui="{
                    base: 'rounded-lg border border-(--ui-border) bg-(--ui-bg) transition focus:border-primary! focus:ring-1! focus:ring-primary/10!'
                  }"
                  class="w-full"
                  @blur="touched.date = true"
                />
                <p
                  v-if="shouldShowError('date')"
                  class="mt-1.5 text-xs font-medium text-red-500"
                >
                  {{ errors.date }}
                </p>
                <p
                  v-else-if="isWeekend"
                  class="mt-1.5 text-xs text-(--ui-text-muted)"
                >
                  W weekendy warsztat jest zamknięty — auto możesz zostawić na
                  placu, a kluczyki wrzucić do skrytki przy biurze (przyjęcie w
                  poniedziałek
                  <strong>{{ effectiveBookingDate }}</strong>, w pierwszym
                  wolnym terminie).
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
                  <span class="text-primary">*</span>
                </label>

                <p v-if="loadingSlots" role="status">Sprawdzam dostępność…</p>
                <div v-else-if="availabilityError" role="alert">
                  Nie udało się sprawdzić dostępności.
                  <UButton type="button" @click="retryAvailability"
                    >Spróbuj ponownie</UButton
                  >
                </div>

                <div v-else-if="selectedDate" class="space-y-3">
                  <div class="grid grid-cols-3 gap-2">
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
                      Skrytka na kluczyki przy biurze (przyjęcie w poniedziałek
                      {{ effectiveBookingDate }} o
                      {{ selectedTime || firstFreeSlot }})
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
                    v-if="shouldShowError('time')"
                    class="text-xs font-medium text-red-500"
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
                <label class="mb-1.5 block text-xs font-semibold">
                  Imię i nazwisko <span class="text-primary">*</span>
                </label>
                <UInput
                  v-model="guestName"
                  :readonly="!!profile || profilePending"
                  placeholder="Jan Kowalski"
                  :color="shouldShowError('guestName') ? 'error' : undefined"
                  class="w-full"
                  @blur="touched.guestName = true"
                />
                <p
                  v-if="shouldShowError('guestName')"
                  class="mt-1 text-xs font-medium text-red-500"
                >
                  {{ errors.guestName }}
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Telefon kontaktowy <span class="text-primary">*</span>
                </label>
                <UInput
                  v-model="contactPhone"
                  type="tel"
                  placeholder="500 600 700"
                  :color="shouldShowError('contactPhone') ? 'error' : undefined"
                  class="w-full"
                  @blur="touched.contactPhone = true"
                />
                <p
                  v-if="shouldShowError('contactPhone')"
                  class="mt-1 text-xs font-medium text-red-500"
                >
                  {{ errors.contactPhone }}
                </p>
              </div>

              <div>
                <label class="mb-1.5 block text-xs font-semibold">
                  Adres e-mail
                </label>
                <UInput
                  v-model="guestEmail"
                  :readonly="!!profile || profilePending"
                  type="email"
                  placeholder="jan@example.pl"
                  :color="shouldShowError('guestEmail') ? 'error' : undefined"
                  class="w-full"
                  @blur="touched.guestEmail = true"
                />
                <p
                  v-if="shouldShowError('guestEmail')"
                  class="mt-1 text-xs font-medium text-red-500"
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

                <div>
                  <p
                    class="text-xs font-semibold text-(--ui-text-muted) uppercase"
                  >
                    Termin
                  </p>
                  <p class="mt-1 font-semibold">
                    <template v-if="selectedDate && selectedTime && !isDayFull">
                      <span v-if="dropOffInLocker">
                        Skrytka: {{ selectedDate }} (przyjęcie:
                        {{ effectiveBookingDate }}, {{ selectedTime }})
                      </span>
                      <span v-else>
                        {{ selectedDate }}, godz. {{ selectedTime }}
                      </span>
                    </template>
                    <template v-else> Wybierz datę i godzinę </template>
                  </p>
                </div>

                <!-- Lista brakujących pól widoczna w podsumowaniu -->
                <div
                  v-if="!isFormValid"
                  class="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300"
                >
                  <p class="mb-1 font-semibold">
                    Aby wysłać formularz, uzupełnij:
                  </p>
                  <ul class="list-disc space-y-0.5 pl-4">
                    <li v-for="msg in validationMessages" :key="msg">
                      {{ msg }}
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
                  icon="i-lucide-calendar-check"
                  :loading="isSubmitting"
                  :disabled="
                    loadingSlots ||
                    availabilityError ||
                    isDayFull ||
                    profilePending ||
                    !!profileError
                  "
                  class="cursor-pointer font-semibold text-(--ui-text-inverted)"
                  @click="submitBooking"
                >
                  Potwierdź rezerwację
                </UButton>

                <p class="text-center text-[11px] text-(--ui-text-muted)">
                  Płatność dopiero po wykonaniu usługi i akceptacji kosztorysu.
                </p>
              </div>
            </UCard>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
