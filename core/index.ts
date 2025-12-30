// core/index.ts
// =============================================================================
// Core Module Barrel Export
// =============================================================================
// This file provides a clean entry point for importing core canvas functionality.
// All canvas-related classes can be imported from '~/core'
// =============================================================================

// Main canvas controller
export { HeartCanvas } from './canvas/HeartCanvas'

// Viewport (zoom/pan)
export { Viewport } from './canvas/Viewport'

// Tile management
export { TileManager } from './tiles/TileManager'
export { TileRenderer } from './tiles/TileRenderer'
export { generateHeartTiles } from './tiles/HeartShapeGenerator'

// Spatial indexing
export { SpatialIndex } from './spatial/SpatialIndex'

// Input handling
export { GestureHandler } from './input/GestureHandler'
