// core/tiles/TileManager.ts
// =============================================================================
// Tile Manager - Tile Lifecycle and LOD Controller
// =============================================================================
// Manages which tiles are visible and at what level of detail.
// Key responsibilities:
// - Viewport culling (only render visible tiles)
// - LOD switching based on zoom level
// - Object pooling for performance
// - Hover/selection state
// =============================================================================

import * as PIXI from 'pixi.js'
import { Viewport } from '../canvas/Viewport'
import { SpatialIndex } from '../spatial/SpatialIndex'
import { TileRenderer } from './TileRenderer'
import type { TileData, LODLevel, ViewportBounds } from '~/types/canvas'

/**
 * TileManager - Orchestrates tile rendering and visibility
 * 
 * PERFORMANCE OPTIMIZATIONS:
 * 
 * 1. VIEWPORT CULLING
 *    Only tiles visible in the current viewport are rendered.
 *    With 10k tiles, typically only 100-500 are visible at once.
 * 
 * 2. LOD (Level of Detail)
 *    Tiles render differently based on zoom:
 *    - Zoomed out: Simple colored dots (fast)
 *    - Zoomed in: Full detail with text (rich)
 * 
 * 3. BATCHED RENDERING
 *    Low-LOD tiles use ParticleContainer for GPU instancing.
 *    This batches thousands of draw calls into one.
 * 
 * 4. UPDATE THROTTLING
 *    Updates are scheduled, not immediate, preventing multiple
 *    updates per frame during rapid zoom/pan.
 */
export class TileManager {
  // Parent container
  private worldContainer: PIXI.Container
  private viewport: Viewport
  
  // Tile data and spatial index
  private tiles: Map<string, TileData> = new Map()
  private spatialIndex: SpatialIndex = new SpatialIndex()
  
  // Render containers (separated by LOD for batching)
  private lod0Container: PIXI.ParticleContainer | null = null // Dots
  private lod1Container: PIXI.ParticleContainer | null = null // Small rects
  private lod2Container: PIXI.Container | null = null         // Medium detail
  private lod3Container: PIXI.Container | null = null         // Full detail
  
  // Renderer for creating tile graphics
  private renderer: TileRenderer
  
  // Visibility tracking
  private visibleTileIds: Set<string> = new Set()
  private renderedTiles: Map<string, PIXI.DisplayObject> = new Map()
  
  // Current LOD level (global, based on zoom)
  private currentLOD: LODLevel = 0
  
  // Hover state
  private hoveredTileId: string | null = null
  private hoverHighlight: PIXI.Graphics | null = null
  
  // Update scheduling
  private updateScheduled = false
  
  // LOD thresholds with hysteresis
  // HOW ZOOM SCALE MAPS TO VISUAL DETAIL:
  // Scale < 0.15  → LOD 0 (dots)
  // Scale 0.15-0.5 → LOD 1 (small rectangles)
  // Scale 0.5-1.5  → LOD 2 (post-it shape + truncated text)
  // Scale > 1.5    → LOD 3 (full detail)
  private readonly LOD_THRESHOLDS = {
    // Upgrade thresholds (going from zoomed out to zoomed in)
    up: [0.17, 0.55, 1.6],
    // Downgrade thresholds (with hysteresis to prevent flickering)
    down: [0.13, 0.45, 1.4],
  }

  constructor(worldContainer: PIXI.Container, viewport: Viewport) {
    this.worldContainer = worldContainer
    this.viewport = viewport
    this.renderer = new TileRenderer()
    
    this.setupContainers()
  }

  /**
   * Set up LOD-specific containers
   * 
   * ParticleContainer is used for LOD 0 and 1 because:
   * - It batches all children into a single draw call
   * - Can handle 10k+ sprites at 60fps
   * - Limited to simple transforms (position, scale, tint)
   */
  private setupContainers(): void {
    // LOD 0: Particle container for dots (max performance)
    this.lod0Container = new PIXI.ParticleContainer({
      dynamicProperties: {
        position: true,
        tint: true,
        scale: false,
        rotation: false,
      },
    })
    this.lod0Container.label = 'lod0-dots'
    this.lod0Container.visible = false
    this.worldContainer.addChild(this.lod0Container)
    
    // LOD 1: Particle container for small rectangles
    this.lod1Container = new PIXI.ParticleContainer({
      dynamicProperties: {
        position: true,
        tint: true,
        scale: false,
        rotation: false,
      },
    })
    this.lod1Container.label = 'lod1-rects'
    this.lod1Container.visible = false
    this.worldContainer.addChild(this.lod1Container)
    
    // LOD 2: Regular container for medium detail
    this.lod2Container = new PIXI.Container()
    this.lod2Container.label = 'lod2-medium'
    this.lod2Container.visible = false
    this.worldContainer.addChild(this.lod2Container)
    
    // LOD 3: Regular container for full detail
    this.lod3Container = new PIXI.Container()
    this.lod3Container.label = 'lod3-full'
    this.lod3Container.visible = false
    this.worldContainer.addChild(this.lod3Container)
    
    // Hover highlight (always on top)
    this.hoverHighlight = new PIXI.Graphics()
    this.hoverHighlight.label = 'hover-highlight'
    this.hoverHighlight.visible = false
    this.worldContainer.addChild(this.hoverHighlight)
  }

  /**
   * Load tiles into the manager
   */
  setTiles(tiles: TileData[]): void {
    this.tiles.clear()
    this.spatialIndex.clear()
    
    for (const tile of tiles) {
      this.tiles.set(tile.id, tile)
      this.spatialIndex.insert(tile.id, tile.position)
    }
    
    // Pre-create sprites for LOD 0 and 1 (they're always the same)
    this.renderer.preloadSprites(tiles)
    
    this.scheduleUpdate()
  }

  /**
   * Schedule a visibility update (throttled)
   * 
   * PERFORMANCE: Multiple calls to scheduleUpdate() in the same frame
   * only result in one actual update. This prevents redundant work
   * during rapid zoom/pan gestures.
   */
  scheduleUpdate(): void {
    if (this.updateScheduled) return
    
    this.updateScheduled = true
    requestAnimationFrame(() => {
      this.updateVisibleTiles()
      this.updateScheduled = false
    })
  }

  /**
   * Update which tiles are visible and at what LOD
   * 
   * ALGORITHM:
   * 1. Calculate current LOD from zoom scale
   * 2. Get viewport bounds
   * 3. Query spatial index for tiles in bounds
   * 4. Show/hide appropriate container
   * 5. Update tile positions in active container
   */
  updateVisibleTiles(): void {
    const scale = this.viewport.getScale()
    const bounds = this.viewport.getWorldBounds()
    
    // Determine LOD level
    const newLOD = this.calculateLOD(scale)
    const lodChanged = newLOD !== this.currentLOD
    
    if (lodChanged) {
      this.switchLOD(this.currentLOD, newLOD)
      this.currentLOD = newLOD
    }
    
    // Get visible tile IDs from spatial index
    const newVisibleIds = this.spatialIndex.query(bounds)
    
    // Update tile visibility in current LOD container
    this.updateTilesInContainer(newVisibleIds, lodChanged)
    
    this.visibleTileIds = newVisibleIds
  }

  /**
   * Calculate LOD level from zoom scale with hysteresis
   * 
   * HYSTERESIS: We use different thresholds for upgrading vs downgrading.
   * This prevents rapid LOD switching when the scale is near a threshold.
   */
  private calculateLOD(scale: number): LODLevel {
    const thresholds = this.currentLOD < 3 ? this.LOD_THRESHOLDS.up : this.LOD_THRESHOLDS.down
    
    // Check for upgrade
    if (this.currentLOD < 3) {
      for (let i = this.currentLOD; i < 3; i++) {
        if (scale >= this.LOD_THRESHOLDS.up[i]) {
          return (i + 1) as LODLevel
        }
      }
    }
    
    // Check for downgrade
    if (this.currentLOD > 0) {
      for (let i = this.currentLOD - 1; i >= 0; i--) {
        if (scale < this.LOD_THRESHOLDS.down[i]) {
          return i as LODLevel
        }
      }
    }
    
    return this.currentLOD
  }

  /**
   * Switch visibility between LOD containers
   */
  private switchLOD(fromLOD: LODLevel, toLOD: LODLevel): void {
    // Hide old container
    this.getContainerForLOD(fromLOD).visible = false
    
    // Clear old container's children if switching to different type
    if (this.isParticleContainerLOD(fromLOD) !== this.isParticleContainerLOD(toLOD)) {
      this.clearContainer(fromLOD)
    }
    
    // Show new container
    this.getContainerForLOD(toLOD).visible = true
  }

  /**
   * Update tiles in the current LOD container
   */
  private updateTilesInContainer(visibleIds: Set<string>, forceClear: boolean): void {
    const container = this.getContainerForLOD(this.currentLOD)
    
    if (forceClear) {
      // Clear and rebuild when LOD changes
      container.removeChildren()
      this.renderedTiles.clear()
    }
    
    // Remove tiles that are no longer visible
    for (const [id, displayObj] of this.renderedTiles) {
      if (!visibleIds.has(id)) {
        displayObj.visible = false
        // Don't remove from container (pooling)
      }
    }
    
    // Add or update visible tiles
    for (const id of visibleIds) {
      const tile = this.tiles.get(id)
      if (!tile) continue
      
      let displayObj = this.renderedTiles.get(id)
      
      if (!displayObj || forceClear) {
        // Create new display object
        displayObj = this.renderer.createTile(tile, this.currentLOD)
        container.addChild(displayObj)
        this.renderedTiles.set(id, displayObj)
      }
      
      displayObj.visible = true
      displayObj.position.set(tile.position.x, tile.position.y)
    }
  }

  /**
   * Get container for a given LOD level
   */
  private getContainerForLOD(lod: LODLevel): PIXI.Container {
    switch (lod) {
      case 0: return this.lod0Container!
      case 1: return this.lod1Container!
      case 2: return this.lod2Container!
      case 3: return this.lod3Container!
    }
  }

  /**
   * Check if LOD uses ParticleContainer
   */
  private isParticleContainerLOD(lod: LODLevel): boolean {
    return lod === 0 || lod === 1
  }

  /**
   * Clear a container
   */
  private clearContainer(lod: LODLevel): void {
    this.getContainerForLOD(lod).removeChildren()
    // Clear rendered tiles tracking if we're clearing the active container
    if (lod === this.currentLOD) {
      this.renderedTiles.clear()
    }
  }

  /**
   * Get tile at a world position (for click/tap detection)
   */
  getTileAtPosition(worldX: number, worldY: number): string | null {
    // Query a small area around the point
    const hitRadius = 20 / this.viewport.getScale() // Scale-independent hit area
    const bounds = {
      left: worldX - hitRadius,
      right: worldX + hitRadius,
      top: worldY - hitRadius,
      bottom: worldY + hitRadius,
    }
    
    const candidates = this.spatialIndex.query(bounds)
    
    // Find the closest tile to the point
    let closestId: string | null = null
    let closestDist = Infinity
    
    for (const id of candidates) {
      const tile = this.tiles.get(id)
      if (!tile) continue
      
      const dx = tile.position.x - worldX
      const dy = tile.position.y - worldY
      const dist = dx * dx + dy * dy
      
      // Check if point is inside tile bounds
      const halfW = tile.position.width / 2
      const halfH = tile.position.height / 2
      
      if (
        worldX >= tile.position.x - halfW &&
        worldX <= tile.position.x + halfW &&
        worldY >= tile.position.y - halfH &&
        worldY <= tile.position.y + halfH
      ) {
        if (dist < closestDist) {
          closestDist = dist
          closestId = id
        }
      }
    }
    
    return closestId
  }

  /**
   * Set hovered tile (for highlight effect)
   */
  setHoveredTile(tileId: string | null): void {
    if (tileId === this.hoveredTileId) return
    
    this.hoveredTileId = tileId
    
    if (!this.hoverHighlight) return
    
    if (!tileId) {
      this.hoverHighlight.visible = false
      return
    }
    
    const tile = this.tiles.get(tileId)
    if (!tile) {
      this.hoverHighlight.visible = false
      return
    }
    
    // Draw highlight rectangle
    this.hoverHighlight.clear()
    this.hoverHighlight.rect(
      tile.position.x - tile.position.width / 2 - 2,
      tile.position.y - tile.position.height / 2 - 2,
      tile.position.width + 4,
      tile.position.height + 4
    )
    this.hoverHighlight.stroke({ width: 3, color: 0x3b82f6 }) // Tailwind blue-500
    this.hoverHighlight.visible = true
  }

  /**
   * Get count of currently visible tiles
   */
  getVisibleTileCount(): number {
    return this.visibleTileIds.size
  }

  /**
   * Get current LOD level
   */
  getCurrentLOD(): LODLevel {
    return this.currentLOD
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.lod0Container?.destroy({ children: true })
    this.lod1Container?.destroy({ children: true })
    this.lod2Container?.destroy({ children: true })
    this.lod3Container?.destroy({ children: true })
    this.hoverHighlight?.destroy()
    this.renderer.destroy()
    
    this.tiles.clear()
    this.visibleTileIds.clear()
    this.renderedTiles.clear()
  }
}
