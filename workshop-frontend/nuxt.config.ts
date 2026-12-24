// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/image',
    '@nuxt/content',
    '@nuxt/ui',
    '@vueuse/nuxt',
    'nuxt-og-image'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  content: { experimental: { sqliteConnector: 'native' } },
  ui: {
    theme: {
      colors: [
        'primary',
        'secondary',
        'neutral',
        'warning',
        'success',
        'error',
        'info',
        'fire'
      ]
    }
  },

  runtimeConfig: {
    public: {
      siteUrl: 'http://localhost:3000',
      apiBase: 'http://localhost:5073/api'
    }
  },

  routeRules: {
    '/docs': { redirect: '/docs/getting-started', prerender: false }
  },

  devServer: {
    host: 'localhost',
    port: 3000
  },

  compatibilityDate: '2026-06-30',

  vite: {
    optimizeDeps: {
      include: ['@nuxt/ui > reka-ui']
    }
  },

  hooks: {
    'vite:extendConfig'(config, { isClient }) {
      if (!isClient) return
      // Nuxt UI dodaje reka-ui do transpile, przez co Vite pomija je przy optymalizacji.
      const deps = config.environments?.client?.optimizeDeps ?? config.optimizeDeps
      if (deps?.exclude) deps.exclude = deps.exclude.filter(name => name !== 'reka-ui')
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  ogImage: {
    enabled: false
  },

  prerender: {
    routes: ['/'],
    crawlLinks: true
  },
})
