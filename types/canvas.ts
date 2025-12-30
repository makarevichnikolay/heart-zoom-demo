// types/canvas.ts
// =============================================================================
// Type Definitions for Heart Canvas
// =============================================================================

/**
 * Level of Detail levels for tile rendering
 * 
 * LOD 0: Minimal - colored dots (zoomed out, seeing thousands of tiles)
 * LOD 1: Low - small colored rectangles
 * LOD 2: Medium - post-it shape with truncated text
 * LOD 3: High - full detail with shadow, border, full text
 */
export type LODLevel = 0 | 1 | 2 | 3

/**
 * Configuration for tile count presets
 * 
 * HOW TO CHANGE TILE COUNT:
 * Import TILE_COUNT_PRESETS and pass the desired count to HeartCanvas.initialize()
 * Example: canvas.initialize(TILE_COUNT_PRESETS.LARGE) // 10,000 tiles
 */
export const TILE_COUNT_PRESETS = {
  SMALL: 500,    // For testing/development
  MEDIUM: 2000,  // Moderate density
  LARGE: 10000,  // Full production target
} as const

export type TileCountPreset = typeof TILE_COUNT_PRESETS[keyof typeof TILE_COUNT_PRESETS]

/**
 * Position and dimensions of a tile in world coordinates
 */
export interface TilePosition {
  x: number       // World X coordinate (center)
  y: number       // World Y coordinate (center)
  width: number   // Tile width in world units
  height: number  // Tile height in world units
}

/**
 * Data associated with each tile (message content)
 */
export interface TileData {
  id: string
  message: string
  author: string
  tier: 'free' | 'premium' | 'featured'
  color: string
  position: TilePosition
}

/**
 * Runtime state of a tile's rendering
 */
export interface TileRenderState {
  id: string
  lod: LODLevel
  visible: boolean
  hovered: boolean
}

/**
 * Viewport state - camera position and zoom
 */
export interface ViewportState {
  worldX: number      // Center X in world coordinates
  worldY: number      // Center Y in world coordinates
  scale: number       // Zoom level (1 = 100%, 0.1 = zoomed out, 5 = zoomed in)
  minScale: number    // Minimum allowed zoom
  maxScale: number    // Maximum allowed zoom
}

/**
 * Rectangular bounds in world coordinates
 */
export interface ViewportBounds {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Unified gesture event from mouse or touch input
 */
export interface GestureEvent {
  type: 'pan:start' | 'pan:move' | 'pan:end' | 'zoom' | 'tap'
  screenX: number
  screenY: number
  deltaX?: number
  deltaY?: number
  scaleDelta?: number
  velocityX?: number
  velocityY?: number
}

/**
 * Canvas configuration options
 */
export interface CanvasConfig {
  tileCount: TileCountPreset
  backgroundColor: number
  enableInertia: boolean
  enableHover: boolean
}

/**
 * Performance metrics for debugging
 */
export interface PerformanceMetrics {
  fps: number
  frameTime: number
  visibleTiles: number
  totalTiles: number
  currentLOD: LODLevel
  memoryUsage?: number
}
