// nuxt.config.ts
// =============================================================================
// Nuxt 3 Configuration for Heart Canvas Prototype
// =============================================================================

export default defineNuxtConfig({
  devtools: { enabled: true },
  
  // SSR enabled for fast initial paint, but canvas renders client-only
  ssr: true,
  
  modules: [
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt',
  ],
  
  // TypeScript configuration
  typescript: {
    strict: true,
    typeCheck: false, // Disable for faster dev, enable in CI
  },
  
  // Tailwind module configuration
  tailwindcss: {
    cssPath: '~/assets/css/main.css',
    configPath: 'tailwind.config.ts',
  },
  
  // Vite optimizations for PixiJS
  vite: {
    // Pre-bundle PixiJS for faster dev server
    optimizeDeps: {
      include: ['pixi.js'],
    },
    
    // Production build optimizations
    build: {
      rollupOptions: {
        output: {
          // Separate PixiJS into its own chunk for better caching
          manualChunks: {
            'pixi': ['pixi.js'],
          },
        },
      },
    },
  },
  
  // App configuration
  app: {
    head: {
      title: 'Heart Canvas Prototype',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no' },
        { name: 'description', content: 'Interactive heart canvas with 10k+ tiles' },
      ],
    },
  },
  
  // Compatibility date
  compatibilityDate: '2024-11-01',
})
