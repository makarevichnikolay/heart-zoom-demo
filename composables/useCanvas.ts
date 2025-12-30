// composables/useCanvas.ts
// =============================================================================
// useCanvas Composable - Bridge between Vue and PixiJS
// =============================================================================
// Provides reactive state and methods for controlling the canvas from Vue.
// Handles lazy loading of PixiJS to avoid SSR issues.
// =============================================================================

import { ref, shallowRef, readonly, onUnmounted } from 'vue'
import type { PerformanceMetrics, TileCountPreset } from '~/types/canvas'

// Dynamic import type for HeartCanvas
type HeartCanvasType = InstanceType<typeof import('~/core').HeartCanvas>

/**
 * useCanvas - Composable for canvas lifecycle management
 * 
 * USAGE:
 * ```vue
 * <script setup>
 * const { 
 *   initCanvas, 
 *   destroyCanvas, 
 *   metrics, 
 *   isInitialized,
 *   zoomIn,
 *   zoomOut,
 *   setTileCount 
 * } = useCanvas()
 * 
 * const containerRef = ref<HTMLElement | null>(null)
 * 
 * onMounted(async () => {
 *   if (containerRef.value) {
 *     await initCanvas(containerRef.value, { tileCount: 2000 })
 *   }
 * })
 * </script>
 * ```
 */
export const useCanvas = () => {
  // Canvas instance (shallowRef because PixiJS objects shouldn't be reactive)
  const canvasInstance = shallowRef<HeartCanvasType | null>(null)
  
  // Reactive state
  const isInitialized = ref(false)
  const isLoading = ref(false)
  const metrics = ref<PerformanceMetrics>({
    fps: 0,
    frameTime: 0,
    visibleTiles: 0,
    totalTiles: 0,
    currentLOD: 0,
  })
  const hoveredTileId = ref<string | null>(null)
  const selectedTileId = ref<string | null>(null)
  const currentTileCount = ref<TileCountPreset>(2000)

  /**
   * Initialize the canvas
   * 
   * HOW TO CHANGE TILE COUNT:
   * Pass tileCount in the config parameter:
   * await initCanvas(container, { tileCount: 10000 })
   * 
   * Or use the setTileCount() method after initialization.
   */
  const initCanvas = async (
    container: HTMLElement,
    config: { tileCount?: TileCountPreset } = {}
  ): Promise<void> => {
    if (isInitialized.value || isLoading.value) return
    
    isLoading.value = true
    
    try {
      // Dynamic import of PixiJS (client-side only)
      const { HeartCanvas } = await import('~/core')
      
      const tileCount = config.tileCount ?? currentTileCount.value
      currentTileCount.value = tileCount
      
      // Create canvas instance
      canvasInstance.value = new HeartCanvas(container, {
        tileCount,
        enableInertia: true,
        enableHover: true,
      })
      
      // Set up callbacks
      canvasInstance.value.setOnMetricsUpdate((m) => {
        metrics.value = m
      })
      
      canvasInstance.value.setOnTileHover((id) => {
        hoveredTileId.value = id
      })
      
      canvasInstance.value.setOnTileTap((id) => {
        selectedTileId.value = id
      })
      
      // Initialize
      await canvasInstance.value.initialize()
      
      isInitialized.value = true
    } catch (error) {
      console.error('Failed to initialize canvas:', error)
      throw error
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Destroy the canvas and clean up resources
   */
  const destroyCanvas = (): void => {
    if (canvasInstance.value) {
      canvasInstance.value.destroy()
      canvasInstance.value = null
    }
    isInitialized.value = false
    hoveredTileId.value = null
    selectedTileId.value = null
  }

  /**
   * Zoom in by a fixed amount
   */
  const zoomIn = (): void => {
    if (!canvasInstance.value) return
    const currentScale = canvasInstance.value.getScale()
    canvasInstance.value.zoomTo(currentScale * 1.5, true)
  }

  /**
   * Zoom out by a fixed amount
   */
  const zoomOut = (): void => {
    if (!canvasInstance.value) return
    const currentScale = canvasInstance.value.getScale()
    canvasInstance.value.zoomTo(currentScale / 1.5, true)
  }

  /**
   * Reset zoom to show the entire heart
   */
  const resetZoom = (): void => {
    canvasInstance.value?.zoomTo(0.5, true)
  }

  /**
   * Reinitialize with a different tile count
   * 
   * HOW TO CHANGE TILE COUNT AFTER INITIALIZATION:
   * ```
   * const { setTileCount } = useCanvas()
   * await setTileCount(10000)
   * ```
   */
  const setTileCount = async (
    count: TileCountPreset,
    container?: HTMLElement
  ): Promise<void> => {
    const containerEl = container ?? canvasInstance.value?.['container']
    
    if (!containerEl) {
      console.warn('Cannot change tile count: no container available')
      return
    }
    
    destroyCanvas()
    currentTileCount.value = count
    await initCanvas(containerEl as HTMLElement, { tileCount: count })
  }

  /**
   * Clear selected tile
   */
  const clearSelection = (): void => {
    selectedTileId.value = null
  }

  // Cleanup on unmount
  onUnmounted(() => {
    destroyCanvas()
  })

  return {
    // State
    isInitialized: readonly(isInitialized),
    isLoading: readonly(isLoading),
    metrics: readonly(metrics),
    hoveredTileId: readonly(hoveredTileId),
    selectedTileId: readonly(selectedTileId),
    currentTileCount: readonly(currentTileCount),
    
    // Methods
    initCanvas,
    destroyCanvas,
    zoomIn,
    zoomOut,
    resetZoom,
    setTileCount,
    clearSelection,
  }
}
