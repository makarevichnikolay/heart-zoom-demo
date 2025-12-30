<!-- components/canvas/CanvasContainer.vue -->
<!-- ============================================================================
Canvas Container - PixiJS Mount Point
=============================================================================
This component mounts the PixiJS canvas and handles client-side rendering.
Uses <ClientOnly> to prevent SSR issues with PixiJS.

PERFORMANCE NOTES:
- Canvas is rendered client-side only
- PixiJS is dynamically imported to avoid SSR bundling
- Container fills available space
============================================================================ -->

<template>
  <ClientOnly>
    <div 
      ref="containerRef" 
      class="w-full h-full relative bg-slate-50"
      @contextmenu.prevent
    >
      <!-- Loading state -->
      <div 
        v-if="isLoading" 
        class="absolute inset-0 flex items-center justify-center bg-slate-50"
      >
        <div class="flex flex-col items-center gap-3">
          <div class="w-8 h-8 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
          <span class="text-sm text-slate-500">Loading canvas...</span>
        </div>
      </div>
      
      <!-- Debug info overlay -->
      <div 
        v-if="showDebugInfo && isInitialized"
        class="absolute bottom-4 left-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg px-4 py-3 text-xs font-mono"
      >
        <div class="grid grid-cols-2 gap-x-4 gap-y-1">
          <span class="text-slate-500">FPS:</span>
          <span :class="fpsColorClass">{{ metrics.fps }}</span>
          
          <span class="text-slate-500">Frame:</span>
          <span class="text-slate-700">{{ metrics.frameTime.toFixed(1) }}ms</span>
          
          <span class="text-slate-500">Visible:</span>
          <span class="text-slate-700">{{ metrics.visibleTiles.toLocaleString() }}</span>
          
          <span class="text-slate-500">Total:</span>
          <span class="text-slate-700">{{ metrics.totalTiles.toLocaleString() }}</span>
          
          <span class="text-slate-500">LOD:</span>
          <span class="text-slate-700">{{ lodLabel }}</span>
        </div>
      </div>
      
      <!-- Zoom controls -->
      <div 
        v-if="isInitialized"
        class="absolute bottom-4 right-4 flex flex-col gap-2"
      >
        <button
          @click="zoomIn"
          class="w-10 h-10 bg-white rounded-lg shadow-lg flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          title="Zoom in"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
          </svg>
        </button>
        <button
          @click="zoomOut"
          class="w-10 h-10 bg-white rounded-lg shadow-lg flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          title="Zoom out"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
          </svg>
        </button>
        <button
          @click="resetZoom"
          class="w-10 h-10 bg-white rounded-lg shadow-lg flex items-center justify-center text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          title="Reset zoom"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
          </svg>
        </button>
      </div>
      
      <!-- Hovered tile info (desktop) -->
      <div 
        v-if="hoveredTileId && isInitialized"
        class="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg px-3 py-2 text-sm max-w-xs"
      >
        <span class="text-slate-500">Hovering:</span>
        <span class="text-slate-700 ml-1 font-medium">{{ hoveredTileId }}</span>
      </div>
    </div>
    
    <template #fallback>
      <div class="w-full h-full flex items-center justify-center bg-slate-50">
        <div class="flex flex-col items-center gap-3">
          <div class="w-8 h-8 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
          <span class="text-sm text-slate-500">Initializing...</span>
        </div>
      </div>
    </template>
  </ClientOnly>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useCanvasStore } from '~/stores/canvas'
import type { TileCountPreset } from '~/types/canvas'

// Props
const props = defineProps<{
  tileCount?: TileCountPreset
}>()

// Store
const canvasStore = useCanvasStore()

// Composable
const { 
  initCanvas, 
  destroyCanvas, 
  metrics, 
  isInitialized, 
  isLoading,
  hoveredTileId,
  zoomIn,
  zoomOut,
  resetZoom,
  setTileCount,
} = useCanvas()

// Refs
const containerRef = ref<HTMLElement | null>(null)

// Computed
const showDebugInfo = computed(() => canvasStore.showDebugInfo)

const fpsColorClass = computed(() => {
  const fps = metrics.value.fps
  if (fps >= 55) return 'text-green-600'
  if (fps >= 30) return 'text-yellow-600'
  return 'text-red-600'
})

const lodLabel = computed(() => {
  const lod = metrics.value.currentLOD
  switch (lod) {
    case 0: return 'Dots'
    case 1: return 'Rects'
    case 2: return 'Medium'
    case 3: return 'Full'
    default: return `L${lod}`
  }
})

// Initialize canvas on mount
onMounted(async () => {
  if (containerRef.value) {
    const count = props.tileCount ?? canvasStore.tileCount
    await initCanvas(containerRef.value, { tileCount: count })
  }
})

// Cleanup on unmount
onUnmounted(() => {
  destroyCanvas()
})

// Watch for tile count changes
watch(
  () => props.tileCount,
  async (newCount) => {
    if (newCount && containerRef.value) {
      await setTileCount(newCount, containerRef.value)
    }
  }
)
</script>
