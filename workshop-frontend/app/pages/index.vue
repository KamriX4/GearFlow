<script setup lang="ts">
import type { ServiceCategory } from '~/constants/serviceCategories'

const { serviceCategories } = useServiceCategories()

useSeoMeta({
  title: 'Nowoczesny serwis samochodowy online'
})

const hoveredId = ref<number | null>(null)
const selectedHotspot = ref<ServiceCategory | null>(null)

function toggleHotspot(spot: ServiceCategory) {
  selectedHotspot.value = selectedHotspot.value?.id === spot.id ? null : spot
}

const services = [
  {
    title: 'Przeglądy okresowe i olejowe',
    description:
      'Wymiana oleju, filtrów i płynów eksploatacyjnych z pełnym wpisem do cyfrowej książki serwisowej.',
    icon: 'i-lucide-droplets'
  },
  {
    title: 'Układ hamulcowy i zawieszenie',
    description:
      'Diagnostyka luzów, wymiana tarcz, klocków, amortyzatorów i ustawianie geometrii kół.',
    icon: 'i-lucide-disc'
  },
  {
    title: 'Diagnostyka komputerowa',
    description:
      'Odczyt błędów sterowników, diagnostyka układu wtryskowego, DPF oraz elektroniki pojazdu.',
    icon: 'i-lucide-cpu'
  },
  {
    title: 'Mechanika silnikowa i rozrządy',
    description:
      'Kompleksowa wymiana rozrządów, sprzęgieł, dwumas oraz naprawy osprzętu silnika.',
    icon: 'i-lucide-cog'
  },
  {
    title: 'Serwis klimatyzacji',
    description:
      'Napełnianie czynnikiem, sprawdzanie szczelności azotem oraz ozonowanie wnętrza.',
    icon: 'i-lucide-wind'
  },
  {
    title: 'Przegląd przed zakupem',
    description:
      'Szczegółowa weryfikacja stanu technicznego pojazdu przed zakupem wraz z raportem.',
    icon: 'i-lucide-file-check-2'
  }
]
</script>

<template>
  <div>
    <!-- 1. HERO SECTION -->
    <section
      class="relative w-full overflow-hidden border-b border-(--ui-border) bg-white select-none dark:bg-zinc-950"
      @click.self="selectedHotspot = null"
    >
      <!-- TŁO: Zdjęcie auta na 100% szerokości -->
      <div class="absolute inset-0">
        <img
          src="/images/audi_hero.jpg"
          alt="Warsztat samochodowy GearFlow"
          class="h-full w-full object-cover object-center transition-opacity duration-300"
          @click="selectedHotspot = null"
        />
        <!-- Nakładka zależna od motywu: jasna mgiełka w light mode, ciemna w dark mode -->
        <div
          class="pointer-events-none absolute inset-0 bg-radial from-white/25 via-white/10 to-white/40 dark:from-zinc-950/70 dark:via-zinc-950/45 dark:to-zinc-950/85"
        />
      </div>

      <!-- PUNKTY PO BOKACH + KARTY WYCHODZĄCE Z PUNKTÓW (Desktop: od lg w górę) -->
      <div class="hidden lg:block">
        <div
          v-for="spot in serviceCategories"
          :key="spot.id"
          class="absolute -translate-x-1/2 -translate-y-1/2"
          :class="selectedHotspot?.id === spot.id ? 'z-40' : 'z-20'"
          :style="{ left: `${spot.x}%`, top: `${spot.y}%` }"
        >
          <!-- Dymek po najechaniu myszką (jasny w light mode, ciemny w dark mode) -->
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100"
            leave-to-class="opacity-0"
          >
            <div
              v-if="hoveredId === spot.id && selectedHotspot?.id !== spot.id"
              class="dark:border-primary/40 pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-lg border border-(--ui-border) bg-(--ui-bg-elevated)/95 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-(--ui-text) shadow-lg backdrop-blur-sm"
              :class="
                spot.side === 'left' ? 'left-full ml-3' : 'right-full mr-3'
              "
            >
              {{ spot.title }}
            </div>
          </Transition>

          <!-- Przycisk punktu -->
          <button
            type="button"
            :aria-label="spot.title"
            class="group relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full shadow-lg transition-all duration-200 hover:scale-110 focus:outline-none"
            :class="
              selectedHotspot?.id === spot.id
                ? 'bg-primary ring-primary/35 scale-110 text-(--ui-text-inverted) ring-4'
                : 'text-primary border-primary ring-primary/15 hover:ring-primary/35 hover:bg-primary border-2 bg-(--ui-bg-elevated)/95 ring-4 hover:text-(--ui-text-inverted)'
            "
            @mouseenter="hoveredId = spot.id"
            @mouseleave="hoveredId = null"
            @click.stop="toggleHotspot(spot)"
          >
            <UIcon :name="spot.icon" class="relative z-10 h-4 w-4" />
          </button>

          <!-- KARTA SZCZEGÓŁÓW WYCHODZĄCA BEZPOŚREDNIO Z TEGO PUNKTU -->
          <Transition
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-95"
          >
            <div
              v-if="selectedHotspot?.id === spot.id"
              class="dark:border-primary/40 absolute w-80 rounded-2xl border border-(--ui-border) bg-(--ui-bg-elevated)/95 p-4 text-(--ui-text) shadow-2xl backdrop-blur-md"
              :class="[
                spot.side === 'left' ? 'left-full ml-3' : 'right-full mr-3',
                spot.y > 60 ? 'bottom-0' : 'top-0'
              ]"
              @click.stop
            >
              <div class="mb-2.5 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <div
                    class="bg-primary/15 text-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  >
                    <UIcon :name="spot.icon" class="h-4 w-4" />
                  </div>
                  <h3 class="text-sm leading-tight font-bold">
                    {{ spot.title }}
                  </h3>
                </div>

                <UButton
                  icon="i-lucide-x"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  @click="selectedHotspot = null"
                />
              </div>

              <p
                class="mb-1.5 text-[11px] font-semibold tracking-wider text-(--ui-text-muted) uppercase"
              >
                Typowe usterki:
              </p>
              <ul class="mb-4 space-y-1.5">
                <li
                  v-for="issue in spot.issues"
                  :key="issue"
                  class="flex items-start gap-2 text-xs text-(--ui-text-muted)"
                >
                  <UIcon
                    name="i-lucide-check-circle-2"
                    class="text-primary mt-0.5 h-3.5 w-3.5 shrink-0"
                  />
                  <span>{{ issue }}</span>
                </li>
              </ul>

              <UButton
                :to="{
                  path: '/rezerwacja',
                  query: { kategoria: spot.slug }
                }"
                block
                size="sm"
                color="primary"
                icon="i-lucide-calendar-plus"
                class="font-semibold text-(--ui-text-inverted)"
              >
                Umów wizytę
              </UButton>
            </div>
          </Transition>
        </div>
      </div>

      <!-- ŚRODEK: Mniejszy, kompaktowy boks z półprzezroczystym ciemnym tłem -->
      <div
        class="relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
      >
        <div
          class="mx-auto max-w-lg rounded-2xl border border-white/15 bg-zinc-950/40 px-6 py-7 text-center shadow-2xl backdrop-blur-md sm:px-8 sm:py-8"
        >
          <!-- Godziny otwarcia nad hasłem -->
          <div
            class="mb-3 inline-flex items-center gap-2 px-3.5 py-1 text-base font-bold tracking-wider text-white uppercase"
          >
            <UIcon name="i-lucide-clock" class="text-primary h-3.5 w-3.5" />
            <span>OTWARTE: PON–PT 8:00 – 16:00</span>
          </div>
          <h1
            class="mb-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl"
          >
            Profesjonalny serwis. Każda naprawa pod Twoją kontrolą.
          </h1>

          <div
            class="flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <UButton
              to="/rezerwacja"
              size="lg"
              color="primary"
              icon="i-lucide-calendar-plus"
              class="w-full justify-center font-semibold text-(--ui-text-inverted) sm:w-auto"
            >
              Umów wizytę
            </UButton>

            <UButton
              to="/logowanie"
              size="lg"
              color="neutral"
              variant="outline"
              icon="i-lucide-user"
              class="w-full justify-center border-white/25 bg-white/10 text-white hover:bg-white/20 sm:w-auto"
            >
              Strefa Klienta
            </UButton>
          </div>

          <p
            class="mt-4 hidden items-center justify-center gap-1.5 text-sm text-zinc-300 lg:flex"
          >
            <span class="bg-primary h-1.5 w-1.5 rounded-full" />
            Kliknij punkt po lewej lub prawej stronie, aby zobaczyć zakres usług
          </p>
        </div>

        <!-- WERSJA MOBILNA (< lg): Kafelki i karta szczegółów w motywie jasnym/ciemnym -->
        <div class="mx-auto mt-6 max-w-lg lg:hidden">
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="spot in serviceCategories"
              :key="spot.id"
              type="button"
              class="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold backdrop-blur-sm transition"
              :class="
                selectedHotspot?.id === spot.id
                  ? 'border-primary bg-primary text-(--ui-text-inverted)'
                  : 'hover:border-primary/50 border-(--ui-border) bg-(--ui-bg-elevated)/90 text-(--ui-text)'
              "
              @click="toggleHotspot(spot)"
            >
              <UIcon
                :name="spot.icon"
                class="h-4 w-4 shrink-0"
                :class="
                  selectedHotspot?.id === spot.id
                    ? 'text-(--ui-text-inverted)'
                    : 'text-primary'
                "
              />
              <span class="truncate">{{ spot.title }}</span>
            </button>
          </div>

          <!-- Karta szczegółów na telefonie (jasna w light mode, ciemna w dark mode) -->
          <Transition
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0 -translate-y-2"
            enter-to-class="opacity-100 translate-y-0"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100"
            leave-to-class="opacity-0"
          >
            <div
              v-if="selectedHotspot"
              class="dark:border-primary/40 mt-3 rounded-2xl border border-(--ui-border) bg-(--ui-bg-elevated)/95 p-4 text-(--ui-text) shadow-xl backdrop-blur-md"
            >
              <div class="mb-2.5 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <UIcon
                    :name="selectedHotspot.icon"
                    class="text-primary h-4 w-4"
                  />
                  <h3 class="text-sm font-bold">
                    {{ selectedHotspot.title }}
                  </h3>
                </div>
                <UButton
                  icon="i-lucide-x"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  @click="selectedHotspot = null"
                />
              </div>

              <ul class="mb-4 space-y-1.5">
                <li
                  v-for="issue in selectedHotspot.issues"
                  :key="issue"
                  class="flex items-start gap-2 text-xs text-(--ui-text-muted)"
                >
                  <UIcon
                    name="i-lucide-check-circle-2"
                    class="text-primary mt-0.5 h-3.5 w-3.5 shrink-0"
                  />
                  <span>{{ issue }}</span>
                </li>
              </ul>

              <UButton
                :to="{
                  path: '/rezerwacja',
                  query: { kategoria: selectedHotspot.slug }
                }"
                block
                size="sm"
                color="primary"
                icon="i-lucide-calendar-plus"
                class="font-semibold text-(--ui-text-inverted)"
              >
                Umów wizytę
              </UButton>
            </div>
          </Transition>
        </div>
      </div>
    </section>

    <!-- 2. JAK TO DZIAŁA -->
    <section
      id="jak-to-dziala"
      class="border-(--ui-border) bg-(--ui-bg-muted) py-16"
    >
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="mx-auto mb-12 max-w-2xl text-center">
          <h2 class="mb-3 text-3xl font-bold">
            Jak działa obsługa w GearFlow?
          </h2>
          <p class="text-zinc-600 dark:text-zinc-400">
            Zautomatyzowany proces od momentu zgłoszenia aż po wydanie
            kluczyków.
          </p>
        </div>

        <div class="grid grid-cols-1 gap-8 md:grid-cols-3">
          <UCard>
            <div
              class="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500/10 text-lg font-bold text-orange-500"
            >
              1
            </div>
            <h3 class="mb-2 text-lg font-bold">Zgłaszasz usterkę online</h3>
            <p class="text-sm text-zinc-600 dark:text-zinc-400">
              Wybierasz markę, model, opisujesz objawy i wskazujesz dogodny
              termin. Od razu otrzymujesz numer zlecenia.
            </p>
          </UCard>

          <UCard>
            <div
              class="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500/10 text-lg font-bold text-orange-500"
            >
              2
            </div>
            <h3 class="mb-2 text-lg font-bold">
              Zatwierdzasz kosztorys w panelu
            </h3>
            <p class="text-sm text-zinc-600 dark:text-zinc-400">
              Po diagnostyce mechanik wysyła wycenę części i robocizny.
              Akceptujesz ją online bez niespodzianek przy odbiorze.
            </p>
          </UCard>

          <UCard>
            <div
              class="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500/10 text-lg font-bold text-orange-500"
            >
              3
            </div>
            <h3 class="mb-2 text-lg font-bold">
              Odbierasz auto z historią PDF
            </h3>
            <p class="text-sm text-zinc-600 dark:text-zinc-400">
              Dostajesz powiadomienie o gotowości pojazdu, a pełna karta
              serwisowa zapisuje się w Twoim wirtualnym garażu.
            </p>
          </UCard>
        </div>
      </div>
    </section>

    <!-- 3. USŁUGI -->
    <section id="uslugi" class="py-16">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          class="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end"
        >
          <div>
            <h2 class="mb-2 text-3xl font-bold">Zakres usług serwisowych</h2>
            <p class="text-zinc-600 dark:text-zinc-400">
              Kompleksowa obsługa samochodów osobowych i dostawczych.
            </p>
          </div>
          <UButton
            to="/rezerwacja"
            color="primary"
            variant="soft"
            icon="i-lucide-arrow-right"
            trailing
          >
            Przejdź do formularza wizyty
          </UButton>
        </div>

        <div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <UCard
            v-for="service in services"
            :key="service.title"
            class="transition hover:border-orange-500/50"
          >
            <div class="flex items-start gap-4">
              <div
                class="shrink-0 rounded-lg bg-zinc-100 p-2.5 text-orange-500 dark:bg-zinc-800"
              >
                <UIcon :name="service.icon" class="h-6 w-6" />
              </div>
              <div>
                <h3 class="mb-1 text-base font-bold">
                  {{ service.title }}
                </h3>
                <p
                  class="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400"
                >
                  {{ service.description }}
                </p>
              </div>
            </div>
          </UCard>
        </div>
      </div>
    </section>
  </div>
</template>
