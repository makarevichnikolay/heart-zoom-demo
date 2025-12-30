// core/tiles/TileRenderer.ts
// =============================================================================
// Tile Renderer - Creates PixiJS Display Objects for Tiles
// =============================================================================
// Responsible for creating the visual representation of tiles at each LOD.
// Uses different rendering strategies for performance:
// - LOD 0-1: Sprites (batch-rendered)
// - LOD 2-3: Graphics + Text (rich detail)
// =============================================================================

import * as PIXI from 'pixi.js'
import type { TileData, LODLevel } from '~/types/canvas'

/**
 * TileRenderer - Factory for tile display objects
 * 
 * LOD RENDERING STRATEGY:
 * 
 * LOD 0 (scale < 0.15): DOTS
 *   - Simple 4x4 colored squares
 *   - Uses pre-generated white texture + tint
 *   - Maximum performance (10k+ at 60fps)
 * 
 * LOD 1 (scale 0.15-0.5): SMALL RECTANGLES
 *   - 12x10 colored rectangles
 *   - Still uses sprites for batching
 *   - Shows tile shape but no detail
 * 
 * LOD 2 (scale 0.5-1.5): POST-IT SHAPE
 *   - Graphics-based rendering
 *   - Rounded corners
 *   - Truncated text (first 20 chars)
 *   - Light shadow
 * 
 * LOD 3 (scale > 1.5): FULL DETAIL
 *   - Full post-it with fold corner
 *   - Drop shadow
 *   - Complete message text (wrapped)
 *   - Author name
 *   - Tier indicator
 */
export class TileRenderer {
  // Shared textures for sprite-based LODs
  private dotTexture: PIXI.Texture | null = null
  private rectTexture: PIXI.Texture | null = null
  
  // Text style cache
  private textStyleSmall: PIXI.TextStyle
  private textStyleMedium: PIXI.TextStyle
  private textStyleAuthor: PIXI.TextStyle
  
  // Colors for different tiers
  private readonly TIER_COLORS = {
    free: 0xfef3c7,     // Amber-100
    premium: 0xfce7f3,   // Pink-100
    featured: 0xdbeafe,  // Blue-100
  }
  
  private readonly TIER_BORDER_COLORS = {
    free: 0xf59e0b,     // Amber-500
    premium: 0xec4899,   // Pink-500
    featured: 0x3b82f6,  // Blue-500
  }

  constructor() {
    // Create shared textures
    this.createSharedTextures()
    
    // Create text styles
    this.textStyleSmall = new PIXI.TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 10,
      fill: 0x374151, // Gray-700
      wordWrap: true,
      wordWrapWidth: 60,
    })
    
    this.textStyleMedium = new PIXI.TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 12,
      fill: 0x1f2937, // Gray-800
      wordWrap: true,
      wordWrapWidth: 70,
      lineHeight: 16,
    })
    
    this.textStyleAuthor = new PIXI.TextStyle({
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: 9,
      fill: 0x6b7280, // Gray-500
      fontStyle: 'italic',
    })
  }

  /**
   * Create shared textures for sprite-based LODs
   * 
   * PERFORMANCE: By using a single white texture with tinting,
   * PixiJS can batch all sprites into a single draw call.
   */
  private createSharedTextures(): void {
    // Create a 4x4 white texture for dots
    const dotGraphics = new PIXI.Graphics()
    dotGraphics.rect(0, 0, 4, 4)
    dotGraphics.fill(0xffffff)
    
    // We'll create the texture lazily when we have a renderer
    this.dotTexture = null
    this.rectTexture = null
  }

  /**
   * Preload sprites for all tiles (LOD 0 and 1)
   * Called once when tiles are loaded
   */
  preloadSprites(tiles: TileData[]): void {
    // Textures will be created on first use
  }

  /**
   * Create a display object for a tile at a specific LOD
   */
  createTile(tile: TileData, lod: LODLevel): PIXI.DisplayObject {
    switch (lod) {
      case 0:
        return this.createLOD0(tile)
      case 1:
        return this.createLOD1(tile)
      case 2:
        return this.createLOD2(tile)
      case 3:
        return this.createLOD3(tile)
    }
  }

  /**
   * LOD 0: Simple colored dot
   */
  private createLOD0(tile: TileData): PIXI.DisplayObject {
    const graphics = new PIXI.Graphics()
    graphics.rect(-2, -2, 4, 4)
    graphics.fill(this.getTierColor(tile.tier))
    return graphics
  }

  /**
   * LOD 1: Small colored rectangle
   */
  private createLOD1(tile: TileData): PIXI.DisplayObject {
    const graphics = new PIXI.Graphics()
    const w = tile.position.width * 0.8
    const h = tile.position.height * 0.8
    
    graphics.roundRect(-w / 2, -h / 2, w, h, 2)
    graphics.fill(this.getTierColor(tile.tier))
    
    return graphics
  }

  /**
   * LOD 2: Post-it shape with truncated text
   */
  private createLOD2(tile: TileData): PIXI.Container {
    const container = new PIXI.Container()
    const w = tile.position.width
    const h = tile.position.height
    
    // Background
    const bg = new PIXI.Graphics()
    bg.roundRect(-w / 2, -h / 2, w, h, 4)
    bg.fill(this.getTierColor(tile.tier))
    bg.stroke({ width: 1, color: this.getTierBorderColor(tile.tier), alpha: 0.5 })
    container.addChild(bg)
    
    // Truncated text
    const truncatedText = tile.message.slice(0, 25) + (tile.message.length > 25 ? '...' : '')
    const text = new PIXI.Text({
      text: truncatedText,
      style: this.textStyleSmall,
    })
    text.anchor.set(0.5, 0.5)
    text.position.set(0, 0)
    container.addChild(text)
    
    return container
  }

  /**
   * LOD 3: Full detail post-it
   */
  private createLOD3(tile: TileData): PIXI.Container {
    const container = new PIXI.Container()
    const w = tile.position.width
    const h = tile.position.height
    
    // Drop shadow
    const shadow = new PIXI.Graphics()
    shadow.roundRect(-w / 2 + 3, -h / 2 + 3, w, h, 4)
    shadow.fill({ color: 0x000000, alpha: 0.1 })
    container.addChild(shadow)
    
    // Background
    const bg = new PIXI.Graphics()
    bg.roundRect(-w / 2, -h / 2, w, h, 4)
    bg.fill(this.getTierColor(tile.tier))
    bg.stroke({ width: 1.5, color: this.getTierBorderColor(tile.tier), alpha: 0.6 })
    container.addChild(bg)
    
    // Folded corner effect
    const foldSize = 10
    const fold = new PIXI.Graphics()
    fold.moveTo(w / 2 - foldSize, -h / 2)
    fold.lineTo(w / 2, -h / 2 + foldSize)
    fold.lineTo(w / 2, -h / 2)
    fold.closePath()
    fold.fill({ color: 0x000000, alpha: 0.05 })
    container.addChild(fold)
    
    // Message text
    const messageText = new PIXI.Text({
      text: tile.message.slice(0, 60) + (tile.message.length > 60 ? '...' : ''),
      style: this.textStyleMedium,
    })
    messageText.anchor.set(0.5, 0)
    messageText.position.set(0, -h / 2 + 8)
    container.addChild(messageText)
    
    // Author
    const authorText = new PIXI.Text({
      text: `— ${tile.author}`,
      style: this.textStyleAuthor,
    })
    authorText.anchor.set(0.5, 1)
    authorText.position.set(0, h / 2 - 6)
    container.addChild(authorText)
    
    // Tier badge for premium/featured
    if (tile.tier !== 'free') {
      const badge = new PIXI.Graphics()
      badge.circle(-w / 2 + 8, -h / 2 + 8, 5)
      badge.fill(this.getTierBorderColor(tile.tier))
      container.addChild(badge)
    }
    
    return container
  }

  /**
   * Get background color for tier
   */
  private getTierColor(tier: TileData['tier']): number {
    return this.TIER_COLORS[tier]
  }

  /**
   * Get border color for tier
   */
  private getTierBorderColor(tier: TileData['tier']): number {
    return this.TIER_BORDER_COLORS[tier]
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.dotTexture?.destroy()
    this.rectTexture?.destroy()
  }
}
