<script setup lang="ts">
const isMobileMenuOpen = ref(false)
</script>

<template>
  <div class="flex min-h-screen flex-col bg-(--ui-bg) text-(--ui-text)">
    <!-- Górny pasek nawigacji -->
    <header
      class="sticky top-0 z-50 border-b border-(--ui-border) bg-(--ui-bg)/80 backdrop-blur"
    >
      <div
        class="relative mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
      >
        <div class="flex items-center gap-6">
          <!-- Logo GearFlow -->
          <NuxtLink
            to="/"
            class="flex items-center gap-2.5 text-xl font-bold tracking-tight"
          >
            <div
              class="bg-fire-500 flex h-8 w-8 items-center justify-center rounded-lg text-white"
            >
              <UIcon name="i-lucide-wrench" class="h-5 w-5" />
            </div>
            <span class="inline-flex">
              <span>Gear</span>
              <span class="text-fire-500">Flow</span>
            </span>
          </NuxtLink>

          <!-- Menu główne (Desktop) -->
          <nav
            class="hidden items-center gap-1 lg:flex xl:absolute xl:left-1/2 xl:-translate-x-1/2"
          >
            <UButton to="/" color="neutral" variant="ghost"
              >Strona główna</UButton
            >
            <UButton to="/#uslugi" color="neutral" variant="ghost"
              >Usługi</UButton
            >
            <UButton to="/#jak-to-dziala" color="neutral" variant="ghost"
              >Jak to działa</UButton
            >
            <UButton to="/status" color="neutral" variant="ghost"
              >Sprawdź status</UButton
            >
            <UButton to="/kontakt" color="neutral" variant="ghost"
              >Kontakt</UButton
            >
          </nav>
        </div>

        <!-- Akcje po prawej -->
        <div class="flex shrink-0 items-center gap-1 sm:gap-2">
          <!-- Przełącznik Light / Dark mode -->
          <UButton
            color="neutral"
            variant="ghost"
            aria-label="Przełącz motyw"
            @click="
              $colorMode.preference
                = $colorMode.value === 'dark' ? 'light' : 'dark'
            "
          >
            <UIcon name="i-lucide-moon" class="h-5 w-5 dark:hidden" />
            <UIcon name="i-lucide-sun" class="hidden h-5 w-5 dark:block" />
          </UButton>

          <UButton
            to="/logowanie"
            color="neutral"
            variant="outline"
            icon="i-lucide-user"
            aria-label="Strefa Klienta"
            class="bg-(--ui-bg-accented)/70 text-(--ui-text) hover:bg-(--ui-bg-accented)"
          >
            <span class="hidden sm:inline">Strefa Klienta</span>
          </UButton>

          <UButton
            to="/rezerwacja"
            color="primary"
            icon="i-lucide-calendar-plus"
            class="font-semibold"
          >
            <span class="hidden sm:inline">Umów wizytę</span>
          </UButton>

          <!-- Przycisk otwierający menu mobilne (tylko poniżej md) -->
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-menu"
            class="lg:hidden"
            aria-label="Otwórz menu"
            @click="isMobileMenuOpen = true"
          />
        </div>
      </div>
    </header>

    <!-- Wysuwane menu mobilne (Slideover) -->
    <USlideover v-model:open="isMobileMenuOpen" title="Menu" side="right">
      <template #body>
        <div class="flex flex-col gap-2">
          <UButton
            to="/"
            color="neutral"
            variant="ghost"
            size="lg"
            icon="i-lucide-house"
            class="justify-start"
            @click="isMobileMenuOpen = false"
          >
            Storna główna
          </UButton>

          <UButton
            to="/#uslugi"
            color="neutral"
            variant="ghost"
            size="lg"
            icon="i-lucide-wrench"
            class="justify-start"
            @click="isMobileMenuOpen = false"
          >
            Usługi
          </UButton>

          <UButton
            to="/#jak-to-dziala"
            color="neutral"
            variant="ghost"
            size="lg"
            icon="i-lucide-info"
            class="justify-start"
            @click="isMobileMenuOpen = false"
          >
            Jak to działa
          </UButton>

          <UButton
            to="/status"
            color="neutral"
            variant="ghost"
            size="lg"
            icon="i-lucide-search"
            class="justify-start"
            @click="isMobileMenuOpen = false"
          >
            Sprawdź status
          </UButton>

          <UButton
            to="/kontakt"
            color="neutral"
            variant="ghost"
            size="lg"
            icon="i-lucide-mail"
            class="justify-start"
            @click="isMobileMenuOpen = false"
          >
            Kontakt
          </UButton>

          <USeparator class="my-3" />

          <!-- Strefa Klienta i Umów wizytę w menu mobilnym -->
          <UButton
            to="/logowanie"
            color="neutral"
            variant="outline"
            size="lg"
            icon="i-lucide-user"
            class="justify-center bg-(--ui-bg-accented)/70 text-(--ui-text)"
            @click="isMobileMenuOpen = false"
          >
            Strefa Klienta
          </UButton>

          <UButton
            to="/rezerwacja"
            color="primary"
            size="lg"
            icon="i-lucide-calendar-plus"
            class="mt-1 justify-center font-semibold"
            @click="isMobileMenuOpen = false"
          >
            Umów wizytę
          </UButton>
        </div>
      </template>
    </USlideover>

    <!-- Główna treść strony -->
    <main class="flex-1">
      <slot />
    </main>

    <!-- Stopka -->
    <footer
      class="mt-16 border-t border-(--ui-border) bg-(--ui-bg-muted) py-10"
    >
      <div
        class="mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 px-4 text-sm text-(--ui-text-muted) sm:px-6 md:grid-cols-3 lg:px-8"
      >
        <!-- Lewa kolumna: Logo -->
        <div
          class="flex items-center justify-center gap-2 font-semibold text-(--ui-text) md:justify-start"
        >
          <UIcon name="i-lucide-wrench" class="text-fire-500 h-4 w-4" />
          <span>GearFlow Auto Service</span>
        </div>

        <!-- Środkowa kolumna: Prawa zastrzeżone -->
        <p class="text-center">
          &copy; {{ new Date().getFullYear() }} GearFlow. Wszelkie prawa
          zastrzeżone.
        </p>

        <!-- Prawa kolumna: Linki jeden pod drugim -->
        <div class="flex flex-col items-center gap-2 md:items-end">
          <NuxtLink
            to="/rezerwacja"
            class="transition hover:text-(--ui-primary)"
            >Zgłoś usterkę</NuxtLink
          >
          <NuxtLink to="/kontakt" class="transition hover:text-(--ui-primary)"
            >Formularz kontaktowy</NuxtLink
          >
          <NuxtLink to="/panel" class="transition hover:text-(--ui-primary)"
            >Panel pracownika</NuxtLink
          >
        </div>
      </div>
    </footer>
  </div>
</template>
