interface Availability {
  isDayFull: boolean
  remainingDaily: number
  fullSlots: string[]
}

function tomorrow() {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Warsaw'
  }).format()
  const date = new Date(today + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

export function useBookingForm() {
  const route = useRoute()
  const config = useRuntimeConfig()
  const { allServiceCategories, pending: categoriesPending } =
    useServiceCategories()

  // --- OPCJE STAŁE ---
  const fuelOptions = [
    'Benzyna',
    'Diesel',
    'Benzyna + LPG',
    'Hybryda',
    'Elektryczny'
  ]
  const transmissionOptions = ['Manualna', 'Automatyczna']
  const availableSlots = ['08:00', '09:30', '11:00', '12:30', '14:30']

  // --- STAN FORMULARZA ---
  const selectedCategoryIds = ref<number[]>([])
  const faultDescription = ref('')

  // Pojazd
  const brand = ref('')
  const model = ref('')
  const year = ref<number | undefined>(undefined)
  const fuelType = ref<string | undefined>(undefined)
  const transmissionType = ref<string | undefined>(undefined)
  const licensePlate = ref('')
  const vin = ref('')

  // Termin
  const initial = useState<{ date: string; slots: Availability } | null>(
    'booking-initial',
    () => null
  )
  const defaultDate = tomorrow()
  const minDate = ref(initial.value?.date ?? defaultDate)
  const selectedDate = ref(initial.value?.date ?? defaultDate)
  const selectedTime = ref('')
  const dropOffInLocker = ref(false)
  const pendingSlot = ref('')

  // Dostępność z API
  const isDayFull = ref(false)
  const remainingDaily = ref(0)
  const availabilityError = ref(false)
  const retryCount = ref(0)
  function retryAvailability() {
    retryCount.value++
  }

  function localDate(d: Date) {
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-')
  }
  const fullSlots = ref<string[]>([])
  const loadingSlots = ref(true)

  // Dane kontaktowe
  const guestName = ref('')
  const contactPhone = ref('')
  const guestEmail = ref('')

  // Walidacja i wysyłka
  const touched = reactive({
    categories: false,
    faultDescription: false,
    brand: false,
    model: false,
    year: false,
    vin: false,
    date: false,
    time: false,
    guestName: false,
    contactPhone: false,
    guestEmail: false
  })
  const showAllErrors = ref(false)
  const isSubmitting = ref(false)
  const submitError = ref<string | null>(null)
  const createdBooking = ref<{ id: number; preferredDate: string } | null>(null)

  // --- LOGIKA WEEKENDU, SKRYTKI I DATY DOCELOWEJ ---
  const isWeekend = computed(() => {
    if (!selectedDate.value) return false
    const day = new Date(`${selectedDate.value}T12:00:00`).getDay()
    return day === 0 || day === 6
  })

  // Bez skrytki: wybrany dzień (Pn-Pt)
  // Ze skrytką (lub w weekend): zawsze najbliższy dzień roboczy PO wybranej dacie
  const effectiveBookingDate = computed<string>(() => {
    if (!selectedDate.value) return ''
    const d = new Date(`${selectedDate.value}T12:00:00`)

    if (dropOffInLocker.value || isWeekend.value) {
      d.setDate(d.getDate() + 1)
      while (d.getDay() === 0 || d.getDay() === 6) {
        d.setDate(d.getDate() + 1)
      }
    }

    return localDate(d)
  })

  // Pierwszy wolny slot w docelowym dniu (dla skrytki, jeśli 08:00 jest już pełne)
  const firstFreeSlot = computed<string>(() => {
    if (
      !selectedDate.value ||
      loadingSlots.value ||
      availabilityError.value ||
      isDayFull.value
    )
      return ''
    return availableSlots.find((slot) => !fullSlots.value.includes(slot)) ?? ''
  })

  // Skrytka jest dostępna, dopóki w docelowym dniu jest jakiekolwiek wolne miejsce
  const isLockerAvailable = computed(
    () => !isDayFull.value && firstFreeSlot.value !== ''
  )

  function fetchSlots(date: string, timeout: number, signal?: AbortSignal) {
    return $fetch<Availability>('/Bookings/availability', {
      baseURL: config.public.apiBase,
      query: { date },
      signal,
      retry: 0,
      timeout
    })
  }

  function applySlots(slots: Availability) {
    isDayFull.value = slots.isDayFull
    remainingDaily.value = slots.remainingDaily
    fullSlots.value = slots.fullSlots
    loadingSlots.value = false
    if (dropOffInLocker.value && !pendingSlot.value) {
      selectedTime.value = firstFreeSlot.value
    }
  }

  // Automatyczne zaznaczenie kategorii z ?kategoria=slug
  watch(
    allServiceCategories,
    (cats) => {
      const slugFromQuery = route.query.kategoria as string | undefined
      if (
        slugFromQuery &&
        cats.length &&
        selectedCategoryIds.value.length === 0
      ) {
        const matched = cats.find((c) => c.slug === slugFromQuery)
        if (matched) {
          selectedCategoryIds.value = [matched.id]
        }
      }
    },
    { immediate: true }
  )

  // Reakcja na zmianę daty w kalendarzu (bez immediate, żeby nie czyścić SSR/startu)
  watch(selectedDate, () => {
    pendingSlot.value = ''
    dropOffInLocker.value = isWeekend.value
    selectedTime.value = ''
    submitError.value = null
  })

  if (import.meta.server) {
    const clientOnly =
      import.meta.dev && useRequestHeader('x-booking-client-only') === '1'
    if (!clientOnly) {
      onServerPrefetch(async () => {
        const date = tomorrow()
        selectedDate.value = date
        dropOffInLocker.value = isWeekend.value
        try {
          const slots = await fetchSlots(effectiveBookingDate.value, 2000)
          initial.value = { date, slots }
          minDate.value = date
          applySlots(slots)
        } catch {
          // Nie blokuj SSR — klient pobierze sloty po zamontowaniu
        }
      })
    }
  } else if (initial.value) {
    applySlots(initial.value.slots)
  }

  onMounted(() => {
    const date = tomorrow()
    minDate.value = date
    if (selectedDate.value !== date) {
      selectedDate.value = date
    } else {
      retryAvailability()
    }
    initial.value = null
  })

  // Pobieranie dostępności dla docelowego dnia przyjęcia (effectiveBookingDate)
  watch(
    [effectiveBookingDate, retryCount],
    async ([targetDate], _, onCleanup) => {
      if (import.meta.server) return
      const request = new AbortController()
      onCleanup(() => request.abort())

      if (!pendingSlot.value) selectedTime.value = ''
      availabilityError.value = false
      isDayFull.value = false
      remainingDaily.value = 0
      fullSlots.value = []
      loadingSlots.value = Boolean(targetDate)
      if (!targetDate) return

      try {
        const data = await fetchSlots(targetDate, 5000, request.signal)
        if (request.signal.aborted) return

        applySlots(data)
        if (pendingSlot.value) {
          const slot = pendingSlot.value
          pendingSlot.value = ''
          selectedTime.value =
            !data.isDayFull && !data.fullSlots.includes(slot) ? slot : ''
        }
      } catch {
        if (!request.signal.aborted) {
          pendingSlot.value = ''
          availabilityError.value = true
          loadingSlots.value = false
        }
      }
    }
  )

  // --- WALIDACJA ---
  const currentYear = new Date().getFullYear() + 1

  const errors = computed(() => {
    const cleanPhone = contactPhone.value.replace(/[\s\-+()]/g, '')
    const cleanVin = vin.value.trim()
    const cleanEmail = guestEmail.value.trim()

    return {
      categories:
        selectedCategoryIds.value.length === 0
          ? 'Wybierz przynajmniej jedną kategorię usługi.'
          : '',
      faultDescription:
        faultDescription.value.trim().length < 5
          ? 'Opisz problem (minimum 5 znaków).'
          : '',
      brand: brand.value.trim().length === 0 ? 'Podaj markę pojazdu.' : '',
      model: model.value.trim().length === 0 ? 'Podaj model pojazdu.' : '',
      year:
        year.value !== undefined &&
        year.value !== null &&
        String(year.value) !== '' &&
        (year.value < 1950 || year.value > currentYear)
          ? `Podaj poprawny rok produkcji (1950–${currentYear}).`
          : '',
      vin:
        cleanVin.length > 0 && cleanVin.length !== 17
          ? `Numer VIN musi mieć dokładnie 17 znaków (obecnie: ${cleanVin.length}).`
          : '',
      date: !selectedDate.value
        ? 'Wybierz datę wizyty.'
        : isDayFull.value
          ? dropOffInLocker.value
            ? `Najbliższy dzień roboczy (${effectiveBookingDate.value}) osiągnął już limit przyjęć. Wybierz inny termin.`
            : 'Wybrany dzień osiągnął już limit przyjęć. Wybierz inną datę.'
          : '',
      time: !selectedTime.value
        ? dropOffInLocker.value
          ? `Brak wolnych miejsc w skrytce na ${effectiveBookingDate.value}.`
          : 'Wybierz godzinę przyjęcia pojazdu lub skrytkę.'
        : '',
      guestName:
        guestName.value.trim().length < 2 ? 'Podaj imię i nazwisko.' : '',
      contactPhone:
        cleanPhone.length < 9
          ? 'Podaj poprawny numer telefonu (min. 9 cyfr).'
          : '',
      guestEmail:
        cleanEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
          ? 'Podaj poprawny adres e-mail.'
          : ''
    }
  })

  const validationMessages = computed(() =>
    Object.values(errors.value).filter((msg) => msg !== '')
  )

  const isFormValid = computed(
    () =>
      !loadingSlots.value &&
      !availabilityError.value &&
      !fullSlots.value.includes(selectedTime.value) &&
      validationMessages.value.length === 0
  )

  function shouldShowError(field: keyof typeof touched): boolean {
    return Boolean(
      (touched[field] || showAllErrors.value) && errors.value[field]
    )
  }

  function toggleCategory(id: number) {
    touched.categories = true
    const idx = selectedCategoryIds.value.indexOf(id)
    if (idx === -1) {
      selectedCategoryIds.value.push(id)
    } else {
      selectedCategoryIds.value.splice(idx, 1)
    }
  }

  function selectSlot(slot: string) {
    if (
      loadingSlots.value ||
      availabilityError.value ||
      isDayFull.value ||
      fullSlots.value.includes(slot) ||
      isWeekend.value
    )
      return

    submitError.value = null
    touched.time = true

    if (!dropOffInLocker.value && selectedTime.value === slot) {
      selectedTime.value = ''
      return
    }

    if (dropOffInLocker.value) {
      pendingSlot.value = slot
      dropOffInLocker.value = false
      return
    }

    selectedTime.value = slot
  }

  function toggleLocker() {
    touched.time = true
    submitError.value = null
    pendingSlot.value = ''

    if (isWeekend.value) {
      dropOffInLocker.value = true
      selectedTime.value = firstFreeSlot.value
      return
    }

    dropOffInLocker.value = !dropOffInLocker.value
    selectedTime.value = ''
  }

  const selectedCategoriesList = computed(() =>
    allServiceCategories.value.filter((c) =>
      selectedCategoryIds.value.includes(c.id)
    )
  )

  // --- WYSYŁKA ---
  async function submitBooking() {
    showAllErrors.value = true
    if (!isFormValid.value || isSubmitting.value) return

    submitError.value = null
    isSubmitting.value = true

    try {
      const preferredDateTime = `${effectiveBookingDate.value}T${selectedTime.value}:00`

      let finalDescription = faultDescription.value.trim()
      if (dropOffInLocker.value) {
        const lockerNote = `[Skrytka na kluczyki – zostawienie auta: ${selectedDate.value}, przyjęcie na serwis: ${effectiveBookingDate.value} o ${selectedTime.value}]`
        finalDescription = `${lockerNote}\n${finalDescription}`
      }

      const res = await $fetch<{ id: number; preferredDate: string }>(
        '/Bookings',
        {
          method: 'POST',
          baseURL: config.public.apiBase,
          body: {
            vehicleId: null,
            brand: brand.value.trim(),
            model: model.value.trim(),
            year: year.value ? Number(year.value) : null,
            fuelType: fuelType.value ?? null,
            transmissionType: transmissionType.value ?? null,
            licensePlate: licensePlate.value.trim().toUpperCase() || null,
            vin: vin.value.trim().toUpperCase() || null,
            preferredDate: preferredDateTime,
            faultDescription: finalDescription,
            contactPhone: contactPhone.value.trim(),
            guestName: guestName.value.trim(),
            guestEmail: guestEmail.value.trim() || null,
            categoryIds: selectedCategoryIds.value
          }
        }
      )

      createdBooking.value = res
    } catch (err: unknown) {
      const fetchErr = err as { status?: number; data?: { message?: string } }
      if (fetchErr.status === 409) retryAvailability()
      submitError.value =
        fetchErr?.data?.message ||
        'Nie udało się zapisać rezerwacji. Sprawdź dane i spróbuj ponownie.'
    } finally {
      isSubmitting.value = false
    }
  }

  return {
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
    submitBooking,
    firstFreeSlot
  }
}
