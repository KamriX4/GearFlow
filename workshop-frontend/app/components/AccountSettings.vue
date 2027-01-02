<script setup lang="ts">
defineProps<{ compact?: boolean }>()
const emit = defineEmits<{ saved: [] }>()
interface Profile {
  firstName: string
  lastName: string
  phone: string
  email: string
  avatar: string | null
}

const api = useClientApi()
const toast = useToast()
const open = ref(false)
const tab = ref('profile')
const tabs = [
  { id: 'profile', label: 'Profil' },
  { id: 'email', label: 'E-mail' },
  { id: 'password', label: 'Hasło' }
]
const saved = ref<Profile>()
const draft = ref<Profile>()
const error = ref('')
const busy = ref(false)
const photoInput = ref<HTMLInputElement>()
const avatar = computed(() => thumbnail(saved.value?.avatar))
const preview = computed(() => thumbnail(draft.value?.avatar))

function thumbnail(raw?: string | null) {
  if (!raw || !import.meta.client) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pixels = Uint8ClampedArray.from(atob(raw), byte => byte.charCodeAt(0))
  canvas.getContext('2d')!.putImageData(new ImageData(pixels, 128, 128), 0, 0)
  return canvas.toDataURL()
}

async function photo(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !draft.value) return
  input.value = ''
  error.value = ''
  if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    error.value = 'Wybierz zdjęcie JPG, PNG lub WebP do 5 MB.'
    return
  }
  busy.value = true
  try {
    const image = await createImageBitmap(file)
    const size = Math.min(image.width, image.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 128, 128)
    image.close()
    let bytes = ''
    for (const byte of ctx.getImageData(0, 0, 128, 128).data) bytes += String.fromCharCode(byte)
    draft.value.avatar = btoa(bytes)
  } catch {
    error.value = 'Nie udało się odczytać zdjęcia.'
  } finally {
    busy.value = false
  }
}

async function load() {
  try {
    saved.value = await api<Profile>('/Account')
    draft.value = { ...saved.value }
    error.value = ''
  } catch {
    error.value = 'Nie udało się pobrać danych konta.'
  }
}

async function save() {
  if (!draft.value || busy.value) return
  const { firstName, lastName, phone, avatar } = draft.value
  if (!/^(\+48\s?)?\d{3}[\s-]?\d{3}[\s-]?\d{3}$/.test(phone)) {
    error.value = 'Podaj poprawny 9-cyfrowy numer telefonu.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    await api('/Account', { method: 'PUT', body: { firstName, lastName, phone, avatar } })
    saved.value = { ...draft.value }
    emit('saved')
    open.value = false
    toast.add({ title: 'Zapisano dane konta', color: 'success' })
  } catch (e) {
    error.value = (e as { data?: { message?: string } }).data?.message || 'Nie udało się zapisać danych. Sprawdź formularz.'
  } finally {
    busy.value = false
  }
}

onMounted(load)
watch(open, visible => {
  if (!visible) return
  tab.value = 'profile'
  error.value = ''
  if (saved.value) draft.value = { ...saved.value }
  else load()
})
</script>

<template>
  <UModal v-model:open="open" title="Ustawienia konta" :description="saved?.email || 'Dane profilu i logowanie'" :dismissible="!busy">
    <UButton aria-label="Ustawienia konta" title="Ustawienia konta" class="client-action" color="neutral" variant="outline">
      <img v-if="avatar" :src="avatar" width="20" height="20" class="rounded-full" alt="Zdjęcie profilowe">
      <UIcon v-else name="i-lucide-settings" class="size-5" />
      <span :class="compact ? 'hidden lg:inline' : ''">Ustawienia konta</span>
    </UButton>
    <template #body>
      <div v-if="draft" class="space-y-5">
        <div class="bg-page grid grid-cols-3 gap-1 rounded-lg p-1">
          <UButton
            v-for="item in tabs"
            :key="item.id"
            color="neutral"
            class="justify-center"
            :aria-pressed="tab === item.id"
            :disabled="busy"
            :variant="tab === item.id ? 'outline' : 'ghost'"
            :class="{ 'bg-default': tab === item.id }"
            @click="tab = item.id; error = ''"
          >{{ item.label }}</UButton>
        </div>
        <form v-if="tab === 'profile'" class="space-y-4" @submit.prevent="save">
          <div class="flex flex-wrap items-center gap-4">
            <img v-if="preview" :src="preview" width="64" height="64" class="rounded-full" alt="Podgląd zdjęcia">
            <span v-else class="bg-page grid size-16 place-items-center rounded-full text-xl font-bold uppercase">
              {{ draft.firstName[0] }}{{ draft.lastName[0] }}
            </span>
            <div class="min-w-0 flex-1">
              <input ref="photoInput" hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Zdjęcie profilowe" :disabled="busy" @change="photo">
              <div class="flex flex-wrap gap-2">
                <UButton type="button" class="client-action" color="neutral" variant="outline" icon="i-lucide-camera" :disabled="busy" @click="photoInput?.click()">
                  {{ draft.avatar ? 'Zmień zdjęcie' : 'Dodaj zdjęcie' }}
                </UButton>
                <UButton v-if="draft.avatar" type="button" color="neutral" variant="ghost" :disabled="busy" @click="draft.avatar = null">Usuń zdjęcie</UButton>
              </div>
              <p class="text-muted mt-1 text-xs">JPG, PNG lub WebP do 5 MB</p>
            </div>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Imię">
              <UInput v-model.trim="draft.firstName" class="w-full" required minlength="2" maxlength="60" autocomplete="given-name" />
            </UFormField>
            <UFormField label="Nazwisko">
              <UInput v-model.trim="draft.lastName" class="w-full" required minlength="2" maxlength="60" autocomplete="family-name" />
            </UFormField>
          </div>
          <UFormField label="Telefon">
            <UInput v-model.trim="draft.phone" type="tel" class="w-full" required maxlength="20" autocomplete="tel" />
          </UFormField>
          <UButton type="submit" block :loading="busy" icon="i-lucide-check">Zapisz dane</UButton>
        </form>
        <AccountCredentials v-else :key="tab" :email-change="tab === 'email'" @busy="busy = $event" />
      </div>
      <p v-else-if="!error" role="status">Wczytuję dane…</p>
      <p v-if="error" role="alert" class="text-error mt-3 text-sm">{{ error }}</p>
    </template>
  </UModal>
</template>
