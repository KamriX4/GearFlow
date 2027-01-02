<script setup lang="ts">
const isMobileMenuOpen = ref(false)
const advisor = ref(false)
const accountLabel = computed(() => advisor.value ? 'Panel doradcy' : 'Strefa Klienta')
const accountPath = computed(() => advisor.value ? '/panel' : '/konto')
</script>

<template>
  <div class="bg-page flex min-h-screen flex-col text-(--ui-text)">
    <!-- Górny pasek nawigacji -->
    <header
      class="bg-default/80 border-default sticky top-0 z-50 border-b backdrop-blur"
    >
      <div
        class="site-width relative flex h-16 items-center justify-between"
      >
        <div class="flex items-center gap-6">
          <!-- Logo GearFlow -->
          <NuxtLink
            to="/"
            aria-label="Gear Flow"
            class="flex items-center gap-2.5 text-xl font-bold tracking-tight"
          >
            <div
              class="bg-fire-500 flex h-8 w-8 items-center justify-center rounded-lg text-white"
            >
              <UIcon name="i-lucide-wrench" class="h-5 w-5" />
            </div>
            <span class="hidden min-[380px]:inline-flex">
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
            <UButton to="/kontakt" color="neutral" variant="ghost"
              >Kontakt</UButton
            >
          </nav>
        </div>

        <!-- Akcje po prawej -->
        <div class="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeSwitch />

          <ClientInbox @role="advisor = $event === 'Advisor'" />
          <UButton
            :to="accountPath"
            color="neutral"
            variant="outline"
            icon="i-lucide-user"
            :aria-label="accountLabel"
            class="client-action"
          >
            <span class="hidden sm:inline">{{ accountLabel }}</span>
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
            :to="accountPath"
            color="neutral"
            variant="outline"
            size="lg"
            icon="i-lucide-user"
            class="client-action justify-center"
            @click="isMobileMenuOpen = false"
          >
            {{ accountLabel }}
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
      class="bg-default border-default border-t py-10"
    >
      <div
        class="site-width grid grid-cols-1 items-center gap-6 text-sm text-(--ui-text-muted) md:grid-cols-3"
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
