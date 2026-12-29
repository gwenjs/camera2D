import { defineConfig } from 'vitepress'

export default defineConfig({
  base: '/camera2D/',
  title: 'Camera2d',
  description: 'Camera2d — GWEN plugin',

  locales: {
    root: { label: 'English', lang: 'en-US' },
    fr: {
      label: 'Français',
      lang: 'fr-FR',
      themeConfig: {
        nav: [{ text: 'Limites', link: '/fr/guide/bounds' }],
        sidebar: [
          { text: 'Limites', link: '/fr/guide/bounds' },
          { text: 'Erreurs', link: '/fr/api/errors' },
        ],
      },
    },
  },

  themeConfig: {
    // Few pages are in French: the language menu goes to the first page of the language.
    i18nRouting: false,
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'API', link: '/api/' },
      { text: 'Examples', link: '/examples/' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Getting Started', link: '/guide/getting-started' },
          { text: 'Bounds', link: '/guide/bounds' },
        ],
      },
      {
        text: 'API',
        items: [
          { text: 'Reference', link: '/api/' },
          { text: 'Errors', link: '/api/errors' },
        ],
      },
      {
        text: 'Examples',
        items: [
          { text: 'Basic Usage', link: '/examples/' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/YOUR_ORG/camera2d' },
    ],
  },
})
