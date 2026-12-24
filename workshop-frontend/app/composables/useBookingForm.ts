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
  const minDate = ref('')
  const selectedDate = ref('')
  onMounted(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    minDate.value = localDate(d)
    selectedDate.value = minDate.value
  })
  const selectedTime = ref('')
  const dropOffInLocker = ref(false)

  // Dostępność z API
  const isDayFull = ref(false)
  const remainingDaily = ref(0)
  const availabilityError = ref(false)
  const retryCount = ref(0)
  function retryAvailability() {
    retryCount.value++
  }

  function localDate(d: Date) {
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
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
    if (!selectedDate.value || loadingSlots.value || availabilityError.value || isDayFull.value) return ''
    return availableSlots.find((slot) => !fullSlots.value.includes(slot)) ?? ''
  })

  // Skrytka jest dostępna, dopóki w docelowym dniu jest jakiekolwiek wolne miejsce
  const isLockerAvailable = computed(
    () => !isDayFull.value && firstFreeSlot.value !== ''
  )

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

  // Reakcja na zmianę daty w kalendarzu
  watch(
    selectedDate,
    () => {
      dropOffInLocker.value = isWeekend.value
      selectedTime.value = ''
      submitError.value = null
    },
    { immediate: true }
  )

  // Pobieranie dostępności dla docelowego dnia przyjęcia (effectiveBookingDate)
  watch(
    [effectiveBookingDate, selectedDate, retryCount],
    async ([targetDate], _, onCleanup) => {
      if (import.meta.server) return
      const request = new AbortController()
      onCleanup(() => request.abort())
      selectedTime.value = ''
      availabilityError.value = false
      isDayFull.value = false
      remainingDaily.value = 0
      fullSlots.value = []
      loadingSlots.value = Boolean(targetDate)
      if (!targetDate) return

      try {
        const data = await $fetch<{
          isDayFull: boolean
          remainingDaily: number
          fullSlots: string[]
        }>('/Bookings/availability', {
          baseURL: config.public.apiBase,
          query: { date: targetDate },
          signal: request.signal,
          retry: 0,
          timeout: 10000
        })
        if (request.signal.aborted) return
        isDayFull.value = data.isDayFull
        remainingDaily.value = data.remainingDaily
        fullSlots.value = data.fullSlots
      } catch {
        if (!request.signal.aborted) availabilityError.value = true
      } finally {
        if (!request.signal.aborted) {
          loadingSlots.value = false
          if (dropOffInLocker.value) selectedTime.value = firstFreeSlot.value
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

  const isFormValid = computed(() =>
    !loadingSlots.value && !availabilityError.value &&
    !fullSlots.value.includes(selectedTime.value) &&
    validationMessages.value.length === 0
  )

  function shouldShowError(field: keyof typeof touched): boolean {
    return Boolean((touched[field] || showAllErrors.value) && errors.value[field])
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
    if (dropOffInLocker.value || loadingSlots.value || availabilityError.value ||
        isDayFull.value || fullSlots.value.includes(slot)) return
    submitError.value = null
    touched.time = true
    selectedTime.value = slot
    dropOffInLocker.value = false
  }

  function toggleLocker() {
    touched.time = true
    if (isWeekend.value) {
      dropOffInLocker.value = true
      selectedTime.value = firstFreeSlot.value
      return
    }
    dropOffInLocker.value = !dropOffInLocker.value
    selectedTime.value = ''
    submitError.value = null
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
