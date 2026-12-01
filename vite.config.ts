import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/locxy-logo.png', 'robots.txt'],
      manifest: {
        id: '/',
        name: 'Locxy',
        short_name: 'Locxy',
        description: 'Zero-knowledge password manager. Your vault is encrypted on your device.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        theme_color: '#080b12',
        background_color: '#080b12',
        lang: 'en',
        dir: 'ltr',
        categories: ['productivity', 'utilities', 'security'],
        icons: [
          {
            src: '/icons/locxy-logo.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/icons/locxy-logo.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          { name: 'Open Generator', short_name: 'Generator', url: '/?view=generator' },
          { name: 'Open Send', short_name: 'Send', url: '/?view=send' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,png,webp,webmanifest}'],
        globIgnores: ['**/*.map'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // App shell assets only. Firestore / Auth / HIBP traffic is NEVER cached.
            urlPattern: /\/assets\/.*\.(?:js|css|woff2|svg|png|webp)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'locxy-static-assets',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ]
      },
      devOptions: { enabled: true, type: 'module' }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  worker: {
    format: 'es'
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    cssCodeSplit: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'firebase';
          }
          if (id.includes('node_modules/@noble')) {
            return 'noble';
          }
          return undefined;
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true
  }
});