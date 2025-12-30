// core/spatial/SpatialIndex.ts
// =============================================================================
// Spatial Index - Grid-Based Spatial Partitioning
// =============================================================================
// Provides O(1) average-case spatial queries for tile visibility.
// Uses a grid-based approach (simpler and faster than quadtree for this use case).
// =============================================================================

import type { TilePosition, ViewportBounds } from '~/types/canvas'

/**
 * SpatialIndex - Efficient spatial queries for tile visibility
 * 
 * PERFORMANCE OPTIMIZATION:
 * Without spatial indexing, finding visible tiles requires O(n) iteration.
 * With 10,000 tiles at 60fps, this would be 600,000 checks per second.
 * 
 * Grid-based indexing reduces this to O(visible cells), typically O(10-50).
 * Each cell contains only tiles that intersect it.
 * 
 * WHY GRID OVER QUADTREE:
 * - Tiles are uniformly distributed in the heart
 * - Grid has simpler, faster queries
 * - Memory overhead is predictable
 * - Updates are O(1) vs O(log n)
 */
export class SpatialIndex {
  // Grid cells: Map from "gridX,gridY" to Set of tile IDs
  private grid: Map<string, Set<string>> = new Map()
  
  // Tile positions for bounds checking
  private tilePositions: Map<string, TilePosition> = new Map()
  
  // Grid configuration
  private cellSize: number = 200 // World units per cell
  
  // Bounds tracking
  private minX = 0
  private maxX = 0
  private minY = 0
  private maxY = 0

  /**
   * Insert a tile into the index
   */
  insert(tileId: string, position: TilePosition): void {
    this.tilePositions.set(tileId, position)
    
    // Update bounds
    this.minX = Math.min(this.minX, position.x - position.width / 2)
    this.maxX = Math.max(this.maxX, position.x + position.width / 2)
    this.minY = Math.min(this.minY, position.y - position.height / 2)
    this.maxY = Math.max(this.maxY, position.y + position.height / 2)
    
    // Find all cells this tile intersects
    const cells = this.getCellsForBounds({
      left: position.x - position.width / 2,
      right: position.x + position.width / 2,
      top: position.y - position.height / 2,
      bottom: position.y + position.height / 2,
    })
    
    // Add tile to each cell
    for (const cell of cells) {
      const key = this.cellKey(cell.x, cell.y)
      if (!this.grid.has(key)) {
        this.grid.set(key, new Set())
      }
      this.grid.get(key)!.add(tileId)
    }
  }

  /**
   * Query tiles within a bounding box
   * Returns Set of tile IDs that may be visible
   * 
   * PERFORMANCE:
   * - Finds which grid cells intersect the viewport
   * - Returns all tiles in those cells
   * - Does NOT do precise bounds checking (handled by TileManager)
   * - Typical query: 10-50 cells, returning 100-500 tile IDs
   */
  query(bounds: ViewportBounds): Set<string> {
    const result = new Set<string>()
    
    // Get all cells that intersect the viewport
    const cells = this.getCellsForBounds(bounds)
    
    // Collect all tile IDs from intersecting cells
    for (const cell of cells) {
      const key = this.cellKey(cell.x, cell.y)
      const tilesInCell = this.grid.get(key)
      
      if (tilesInCell) {
        for (const tileId of tilesInCell) {
          // Quick bounds check
          const pos = this.tilePositions.get(tileId)
          if (pos && this.boundsIntersect(bounds, pos)) {
            result.add(tileId)
          }
        }
      }
    }
    
    return result
  }

  /**
   * Get all grid cells that intersect a bounding box
   */
  private getCellsForBounds(bounds: ViewportBounds): { x: number; y: number }[] {
    const cells: { x: number; y: number }[] = []
    
    const startX = Math.floor(bounds.left / this.cellSize)
    const endX = Math.floor(bounds.right / this.cellSize)
    const startY = Math.floor(bounds.top / this.cellSize)
    const endY = Math.floor(bounds.bottom / this.cellSize)
    
    for (let x = startX; x <= endX; x++) {
      for (let y = startY; y <= endY; y++) {
        cells.push({ x, y })
      }
    }
    
    return cells
  }

  /**
   * Check if viewport bounds intersect a tile position
   */
  private boundsIntersect(viewport: ViewportBounds, tile: TilePosition): boolean {
    const tileLeft = tile.x - tile.width / 2
    const tileRight = tile.x + tile.width / 2
    const tileTop = tile.y - tile.height / 2
    const tileBottom = tile.y + tile.height / 2
    
    return !(
      viewport.right < tileLeft ||
      viewport.left > tileRight ||
      viewport.bottom < tileTop ||
      viewport.top > tileBottom
    )
  }

  /**
   * Generate cell key from coordinates
   */
  private cellKey(x: number, y: number): string {
    return `${x},${y}`
  }

  /**
   * Remove a tile from the index
   */
  remove(tileId: string): void {
    const position = this.tilePositions.get(tileId)
    if (!position) return
    
    const cells = this.getCellsForBounds({
      left: position.x - position.width / 2,
      right: position.x + position.width / 2,
      top: position.y - position.height / 2,
      bottom: position.y + position.height / 2,
    })
    
    for (const cell of cells) {
      const key = this.cellKey(cell.x, cell.y)
      this.grid.get(key)?.delete(tileId)
    }
    
    this.tilePositions.delete(tileId)
  }

  /**
   * Clear all data
   */
  clear(): void {
    this.grid.clear()
    this.tilePositions.clear()
    this.minX = 0
    this.maxX = 0
    this.minY = 0
    this.maxY = 0
  }

  /**
   * Get total number of indexed tiles
   */
  size(): number {
    return this.tilePositions.size
  }

  /**
   * Get world bounds of all indexed tiles
   */
  getWorldBounds(): ViewportBounds {
    return {
      left: this.minX,
      right: this.maxX,
      top: this.minY,
      bottom: this.maxY,
    }
  }
}
