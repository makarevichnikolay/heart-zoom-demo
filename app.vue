<!-- app.vue -->
<!-- ============================================================================
Heart Canvas Prototype - Main Application Entry
=============================================================================
This is the root component for the Heart Canvas prototype.

SCOPE (as specified):
✓ Fullscreen PixiJS canvas
✓ Heart shape composed of tiles
✓ Configurable tile count (500 / 2000 / 10000)
✓ Continuous smooth zoom (mouse wheel + pinch)
✓ Pan via drag
✓ Progressive visual detail (LOD) based on zoom
✓ Highlight tile on hover/tap
✓ Minimal Tailwind UI header

NOT INCLUDED (out of scope):
✗ Routing
✗ Forms
✗ Admin
✗ Auth
✗ Backend

HOW TO CHANGE TILE COUNT:
Use the dropdown in the header, or modify the initial value in stores/canvas.ts
============================================================================ -->

<template>
  <div class="h-screen flex flex-col">
    <!-- Header -->
    <AppHeader @tile-count-change="handleTileCountChange" />
    
    <!-- Canvas (fills remaining space) -->
    <main class="flex-1 overflow-hidden">
      <CanvasContainer :tile-count="currentTileCount" :key="canvasKey" />
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useCanvasStore } from '~/stores/canvas'
import type { TileCountPreset } from '~/types/canvas'

const canvasStore = useCanvasStore()

// Track current tile count for canvas
const currentTileCount = ref<TileCountPreset>(canvasStore.tileCount)

// Key to force canvas re-render on tile count change
const canvasKey = ref(0)

/**
 * Handle tile count change from header
 * 
 * HOW TO CHANGE TILE COUNT PROGRAMMATICALLY:
 * 1. Import useCanvasStore
 * 2. Call canvasStore.setTileCount(count)
 * 3. The canvas will automatically reinitialize
 */
function handleTileCountChange(count: TileCountPreset) {
  currentTileCount.value = count
  // Force canvas remount with new tile count
  canvasKey.value++
}

// Sync with store changes
watch(
  () => canvasStore.tileCount,
  (newCount) => {
    if (newCount !== currentTileCount.value) {
      currentTileCount.value = newCount
      canvasKey.value++
    }
  }
)
</script>

<style>
/* Ensure full height layout */
html, body {
  height: 100%;
  margin: 0;
  padding: 0;
}
</style>
