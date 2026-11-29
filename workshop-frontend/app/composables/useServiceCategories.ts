import {
  serviceCategoriesMeta,
  defaultCategoryMeta,
  type ServiceCategory
} from '~/constants/serviceCategories'

interface ServiceCategoryDto {
  id: number
  slug: string
  name: string
  description: string | null
  isActive: boolean
}

export const useServiceCategories = () => {
  const config = useRuntimeConfig()

  const { data, pending, error, refresh } = useFetch<ServiceCategoryDto[]>(
    '/ServiceCategories',
    {
      baseURL: config.public.apiBase,
      key: 'service-categories',
      default: () => [],
      server: false
    }
  )

  // Wszystkie aktywne kategorie (9 szt. – do formularza rezerwacji i panelu pracownika)
  const allServiceCategories = computed<ServiceCategory[]>(() =>
    (data.value ?? []).map((dto) => {
      const meta = serviceCategoriesMeta[dto.slug] ?? defaultCategoryMeta
      return {
        id: dto.id,
        slug: dto.slug,
        title: dto.name,
        description: dto.description,
        ...meta
      }
    })
  )

  // Tylko 8 kategorii do sekcji Hero (bez kategorii 'inne')
  const serviceCategories = computed<ServiceCategory[]>(() =>
    allServiceCategories.value.filter((c) => c.showOnHero)
  )

  return {
    serviceCategories,
    allServiceCategories,
    pending,
    error,
    refresh
  }
}
