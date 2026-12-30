import { fuelOptions, transmissionOptions } from '~/constants/vehicle'

interface Availability {
  isDayFull: boolean
  remainingDaily: number
  fullSlots: string[]
}

interface RetryForm {
  vehicleId: number | null
  vehicle: Omit<ClientVehicle, 'id'>
  categoryIds: number[]
  faultDescription: string
  contactPhone: string
  guestName: string | null
  guestEmail: string | null
}

function tomorrow() {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Warsaw'
  }).format()
  const date = new Date(today + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

// Tylko na czas przejścia z formularza na stronę statusu.
export function useNewBookingToken() {
  return useState<string | null>('new-booking-token', () => null)
}

export function useBookingForm() {
  const route = useRoute()
  const config = useRuntimeConfig()
  const api = useClientApi()
  const isRetry = route.query.ponow === '1'
  const retryReady = ref(!isRetry)
  const retryPhone = ref('')
  const retryPhoneError = ref(false)
  const retryProblem = ref<'phone' | 'account' | 'unavailable' | 'failed'>()
  const retryBusy = ref(false)
  const retryVehicleId = ref<number | null>(null)
  const { allServiceCategories, pending: categoriesPending } =
    useServiceCategories()

  // --- OPCJE STAŁE ---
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
  const selectedDate = ref(isRetry ? '' : initial.value?.date ?? defaultDate)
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
  const loadingSlots = ref(!isRetry)

  // Dane kontaktowe
  const guestName = ref('')
  const contactPhone = ref('')
  const guestEmail = ref('')

  // Walidacja i wysyłka
  const isSubmitting = ref(false)
  const submitError = ref<string | null>(null)
  const profile = ref<ClientProfile>()
  const profilePending = ref(true)
  const profileError = ref('')
  const savedVehicle = computed(() =>
    profile.value?.vehicles.find(
      (vehicle) => isRetry
        ? vehicle.id === retryVehicleId.value
        : String(vehicle.id) === route.query.pojazd
    )
  )

  function fillVehicle(vehicle: RetryForm['vehicle']) {
    brand.value = vehicle.brand
    model.value = vehicle.model
    year.value = vehicle.year ?? undefined
    fuelType.value = vehicle.fuelType ?? undefined
    transmissionType.value = vehicle.transmissionType ?? undefined
    licensePlate.value = vehicle.licensePlate === 'BRAK' ? '' : vehicle.licensePlate
    vin.value = vehicle.vin ?? ''
  }

  async function restoreBooking() {
    if (retryBusy.value) return
    retryBusy.value = true
    try {
      const data = await api<RetryForm>('/Bookings/retry', {
        method: 'POST',
        body: { token: route.hash.slice(1), phone: retryPhone.value || null }
      })
      retryVehicleId.value = data.vehicleId
      if (data.vehicleId && !savedVehicle.value) {
        retryProblem.value = 'account'
        return
      }
      fillVehicle(savedVehicle.value ?? data.vehicle)
      selectedCategoryIds.value = data.categoryIds
      // Dopisek o skrytce dotyczy tylko poprzedniego terminu.
      faultDescription.value = splitBookingDescription(data.faultDescription).description
      contactPhone.value = data.contactPhone
      if (!profile.value) {
        guestName.value = data.guestName ?? ''
        guestEmail.value = data.guestEmail ?? ''
      }
      retryReady.value = true
    } catch (error) {
      const status = (error as { status?: number }).status
      if (status === 403) {
        retryProblem.value = 'phone'
        retryPhoneError.value = Boolean(retryPhone.value)
      } else if (status === 401) retryProblem.value = 'account'
      else if (status === 400 || status === 404) retryProblem.value = 'unavailable'
      else retryProblem.value = 'failed'
    } finally {
      retryBusy.value = false
    }
  }

  onMounted(async () => {
    try {
      const client = await api<ClientProfile>('/Client')
      profile.value = client
      guestName.value = [client.firstName, client.lastName].join(' ')
      guestEmail.value = client.email
      contactPhone.value ||= client.phone
      const vehicle = savedVehicle.value
      if (vehicle) fillVehicle(vehicle)
      else if (!isRetry && route.query.pojazd) {
        profileError.value = 'Ten pojazd nie jest dostępny na Twoim koncie.'
      }
    } catch (error) {
      if (!isRetry && route.query.pojazd) {
        profileError.value =
          'Nie udało się wczytać pojazdu. Sprawdź, czy jesteś zalogowany.'
      } else if ((error as { status?: number }).status !== 401) {
        profileError.value = 'Nie udało się sprawdzić konta. Odśwież stronę.'
      }
    } finally {
      profilePending.value = false
    }
    if (isRetry) await restoreBooking()
  })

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
        !isRetry &&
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
    if (!clientOnly && !isRetry) {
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
  } else if (!isRetry && initial.value) {
    applySlots(initial.value.slots)
  }

  onMounted(() => {
    const date = tomorrow()
    minDate.value = date
    initial.value = null
    if (isRetry) return
    if (selectedDate.value !== date) {
      selectedDate.value = date
    } else {
      retryAvailability()
    }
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
    const canChooseTime =
      selectedDate.value &&
      !loadingSlots.value &&
      !availabilityError.value &&
      !isDayFull.value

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
            ? `Najbliższy dzień roboczy (${bookingDate(effectiveBookingDate.value)}) osiągnął już limit przyjęć. Wybierz inny termin.`
            : 'Wybrany dzień osiągnął już limit przyjęć. Wybierz inną datę.'
          : '',
      time:
        canChooseTime && !selectedTime.value
          ? dropOffInLocker.value
            ? `Brak wolnych miejsc w skrytce na ${bookingDate(effectiveBookingDate.value)}.`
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

  type BookingField = keyof typeof errors.value
  const invalidFields = computed(() =>
    (Object.keys(errors.value) as BookingField[]).filter(
      (field) => errors.value[field]
    )
  )

  const isFormValid = computed(
    () =>
      !profilePending.value &&
      !profileError.value &&
      !loadingSlots.value &&
      !availabilityError.value &&
      !fullSlots.value.includes(selectedTime.value) &&
      invalidFields.value.length === 0
  )

  function toggleCategory(id: number) {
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

      const { trackingToken } = await api<{ trackingToken: string }>('/Bookings', {
        method: 'POST',
        body: {
          vehicleId: savedVehicle.value?.id ?? null,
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
          guestName: profile.value ? null : guestName.value.trim(),
          guestEmail: profile.value ? null : guestEmail.value.trim() || null,
          categoryIds: selectedCategoryIds.value
        }
      })

      return trackingToken
    } catch (err: unknown) {
      isSubmitting.value = false
      const fetchErr = err as { status?: number; data?: { message?: string } }
      if (fetchErr.status === 409) retryAvailability()
      if (fetchErr.status === 401) {
        profileError.value = 'Sesja wygasła. Zaloguj się ponownie.'
        return
      }
      submitError.value =
        fetchErr?.data?.message ||
        'Nie udało się zapisać rezerwacji. Sprawdź dane i spróbuj ponownie.'
    }
  }

  return {
    isRetry,
    retryReady,
    retryPhone,
    retryPhoneError,
    retryProblem,
    retryBusy,
    restoreBooking,
    profile,
    savedVehicle,
    profilePending,
    profileError,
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
    errors,
    invalidFields,
    toggleCategory,
    selectSlot,
    toggleLocker,
    isSubmitting,
    submitError,
    submitBooking,
    firstFreeSlot
  }
}
