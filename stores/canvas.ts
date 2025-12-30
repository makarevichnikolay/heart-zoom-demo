// stores/canvas.ts
// =============================================================================
// Canvas Store - Global Canvas Configuration State
// =============================================================================
// Manages global canvas settings like tile count presets.
// This store is primarily for UI controls that affect the canvas.
// =============================================================================

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { TILE_COUNT_PRESETS, type TileCountPreset } from '~/types/canvas'

export const useCanvasStore = defineStore('canvas', () => {
  // Current tile count setting
  const tileCount = ref<TileCountPreset>(TILE_COUNT_PRESETS.MEDIUM)
  
  // Show debug info overlay
  const showDebugInfo = ref(true)
  
  // Available presets for UI
  const availablePresets = computed(() => [
    { label: 'Small (500)', value: TILE_COUNT_PRESETS.SMALL },
    { label: 'Medium (2,000)', value: TILE_COUNT_PRESETS.MEDIUM },
    { label: 'Large (10,000)', value: TILE_COUNT_PRESETS.LARGE },
  ])
  
  // Current preset label
  const currentPresetLabel = computed(() => {
    const preset = availablePresets.value.find(p => p.value === tileCount.value)
    return preset?.label ?? `Custom (${tileCount.value})`
  })
  
  /**
   * Set tile count
   */
  function setTileCount(count: TileCountPreset) {
    tileCount.value = count
  }
  
  /**
   * Toggle debug info overlay
   */
  function toggleDebugInfo() {
    showDebugInfo.value = !showDebugInfo.value
  }
  
  return {
    // State
    tileCount,
    showDebugInfo,
    
    // Computed
    availablePresets,
    currentPresetLabel,
    
    // Actions
    setTileCount,
    toggleDebugInfo,
  }
})
