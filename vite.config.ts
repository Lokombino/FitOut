import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // la registrazione la fa main.tsx, solo sul web: nell'app Android il service worker serviva codice vecchio
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FitOut',
        short_name: 'FitOut',
        description: 'Your wardrobe, matched with a swipe',
        lang: 'en',
        theme_color: '#FDF0D5',
        background_color: '#FDF0D5',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        // I file del modello AI arrivano dalla CDN: li teniamo in cache per usarli anche offline.
        runtimeCaching: [
          {
            // modello del riconoscimento capi (Hugging Face)
            urlPattern: /^https:\/\/(huggingface\.co|cdn-lfs.*\.huggingface\.co|.*\.hf\.co)\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: 'ai-classify', expiration: { maxEntries: 50 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: /^https:\/\/staticimgly\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'ai-model',
              expiration: { maxEntries: 200 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // come l'app Android: pagina cross-origin isolated, così il ritaglio usa tutti i core (anche in `vite preview` per i test)
  preview: {
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' },
  },
  optimizeDeps: { exclude: ['@imgly/background-removal'] },
})
