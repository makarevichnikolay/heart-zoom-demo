<!-- components/ui/AppHeader.vue -->
<!-- ============================================================================
App Header - Minimal Tailwind UI Style
=============================================================================
Simple header with logo placeholder and "Create Message" button.
No navigation, no forms - just essential branding and CTA.
============================================================================ -->

<template>
  <header class="bg-white border-b border-slate-200">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div class="flex h-16 items-center justify-between">
        <!-- Logo placeholder -->
        <div class="flex items-center gap-3">
          <!-- Heart icon as logo placeholder -->
          <div class="w-8 h-8 bg-gradient-to-br from-rose-400 to-pink-500 rounded-lg flex items-center justify-center">
            <svg 
              class="w-5 h-5 text-white" 
              fill="currentColor" 
              viewBox="0 0 24 24"
            >
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
            </svg>
          </div>
          <span class="text-lg font-semibold text-slate-900">Heart Canvas</span>
        </div>
        
        <!-- Right side actions -->
        <div class="flex items-center gap-4">
          <!-- Tile count selector -->
          <div class="hidden sm:flex items-center gap-2">
            <label for="tile-count" class="text-sm text-slate-500">Tiles:</label>
            <select
              id="tile-count"
              :value="canvasStore.tileCount"
              @change="handleTileCountChange"
              class="text-sm border-slate-300 rounded-md shadow-sm focus:border-pink-500 focus:ring-pink-500"
            >
              <option 
                v-for="preset in canvasStore.availablePresets" 
                :key="preset.value" 
                :value="preset.value"
              >
                {{ preset.label }}
              </option>
            </select>
          </div>
          
          <!-- Debug toggle -->
          <button
            @click="canvasStore.toggleDebugInfo"
            class="p-2 text-slate-400 hover:text-slate-600 transition-colors"
            :class="{ 'text-pink-500': canvasStore.showDebugInfo }"
            title="Toggle debug info"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </button>
          
          <!-- Create Message button -->
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-md bg-pink-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-pink-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500 transition-colors"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            <span class="hidden sm:inline">Create Message</span>
            <span class="sm:hidden">Create</span>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useCanvasStore } from '~/stores/canvas'
import type { TileCountPreset } from '~/types/canvas'

const canvasStore = useCanvasStore()

// Emit tile count change for parent to handle
const emit = defineEmits<{
  tileCountChange: [count: TileCountPreset]
}>()

function handleTileCountChange(event: Event) {
  const target = event.target as HTMLSelectElement
  const count = parseInt(target.value) as TileCountPreset
  canvasStore.setTileCount(count)
  emit('tileCountChange', count)
}
</script>
