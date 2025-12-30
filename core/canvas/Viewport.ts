// core/canvas/Viewport.ts
// =============================================================================
// Viewport - Zoom and Pan Controller
// =============================================================================
// Manages the camera/viewport state and coordinate transformations.
// Key responsibilities:
// - World ↔ Screen coordinate conversion
// - Zoom toward cursor position
// - Pan with inertia/momentum
// - Viewport bounds calculation for culling
// =============================================================================

import * as PIXI from 'pixi.js'
import type { ViewportState, ViewportBounds } from '~/types/canvas'

/**
 * Viewport - Camera controller for the canvas
 * 
 * COORDINATE SYSTEMS:
 * - Screen: Pixel coordinates on the canvas (0,0 = top-left)
 * - World: Logical coordinates where tiles live (0,0 = center of heart)
 * 
 * The viewport transforms world coordinates to screen coordinates via:
 * screenX = (worldX - viewport.worldX) * scale + screenWidth/2
 * screenY = (worldY - viewport.worldY) * scale + screenHeight/2
 */
export class Viewport {
  // The PixiJS container that gets transformed
  private container: PIXI.Container
  
  // Viewport state
  private state: ViewportState = {
    worldX: 0,      // Camera center X in world coordinates
    worldY: 0,      // Camera center Y in world coordinates
    scale: 0.5,     // Zoom level (start zoomed out to see the whole heart)
    minScale: 0.05, // Can zoom out to see entire heart
    maxScale: 8,    // Can zoom in for fine detail
  }
  
  // Screen dimensions
  private screenWidth: number
  private screenHeight: number
  
  // Inertia state for smooth pan deceleration
  private inertiaVelocityX = 0
  private inertiaVelocityY = 0
  private readonly INERTIA_FRICTION = 0.92 // Decay factor per frame
  private readonly INERTIA_THRESHOLD = 0.1 // Stop when velocity below this
  
  // Animation state
  private animating = false
  private animationStart = 0
  private animationDuration = 0
  private animationStartState: ViewportState | null = null
  private animationTargetState: Partial<ViewportState> | null = null

  constructor(container: PIXI.Container, screenWidth: number, screenHeight: number) {
    this.container = container
    this.screenWidth = screenWidth
    this.screenHeight = screenHeight
    
    // Apply initial transform
    this.applyTransform()
  }

  /**
   * Convert screen coordinates to world coordinates
   * Used for: determining what tile is under cursor, tap position
   */
  screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: (screenX - this.screenWidth / 2) / this.state.scale + this.state.worldX,
      y: (screenY - this.screenHeight / 2) / this.state.scale + this.state.worldY,
    }
  }

  /**
   * Convert world coordinates to screen coordinates
   * Used for: positioning UI elements over tiles
   */
  worldToScreen(worldX: number, worldY: number): { x: number; y: number } {
    return {
      x: (worldX - this.state.worldX) * this.state.scale + this.screenWidth / 2,
      y: (worldY - this.state.worldY) * this.state.scale + this.screenHeight / 2,
    }
  }

  /**
   * Get visible world bounds (for tile culling)
   * 
   * PERFORMANCE OPTIMIZATION:
   * This rectangle is used by TileManager to determine which tiles
   * need to be rendered. Only tiles intersecting these bounds are shown.
   */
  getWorldBounds(): ViewportBounds {
    // Add padding to prevent popping at edges
    const padding = 50 / this.state.scale
    
    const halfWidth = (this.screenWidth / 2) / this.state.scale + padding
    const halfHeight = (this.screenHeight / 2) / this.state.scale + padding
    
    return {
      left: this.state.worldX - halfWidth,
      right: this.state.worldX + halfWidth,
      top: this.state.worldY - halfHeight,
      bottom: this.state.worldY + halfHeight,
    }
  }

  /**
   * Zoom toward a specific screen position
   * 
   * HOW ZOOM WORKS:
   * 1. Convert cursor position to world coordinates BEFORE zoom
   * 2. Apply scale change
   * 3. Convert same cursor position AFTER zoom
   * 4. Adjust pan so the world point stays under cursor
   * 
   * This creates natural "zoom toward cursor" behavior.
   */
  zoomAt(screenX: number, screenY: number, scaleDelta: number): void {
    // Stop any ongoing animation
    this.animating = false
    
    // Remember world point under cursor before zoom
    const worldBefore = this.screenToWorld(screenX, screenY)
    
    // Apply scale change with clamping
    const newScale = Math.max(
      this.state.minScale,
      Math.min(this.state.maxScale, this.state.scale * scaleDelta)
    )
    
    // Only update if scale actually changed
    if (newScale !== this.state.scale) {
      this.state.scale = newScale
      
      // Calculate where that world point ended up after zoom
      const worldAfter = this.screenToWorld(screenX, screenY)
      
      // Adjust pan to compensate
      this.state.worldX += worldBefore.x - worldAfter.x
      this.state.worldY += worldBefore.y - worldAfter.y
      
      this.applyTransform()
    }
  }

  /**
   * Pan the viewport by screen pixel amounts
   */
  pan(screenDeltaX: number, screenDeltaY: number): void {
    // Stop any ongoing animation or inertia
    this.animating = false
    this.inertiaVelocityX = 0
    this.inertiaVelocityY = 0
    
    // Convert screen delta to world delta
    this.state.worldX -= screenDeltaX / this.state.scale
    this.state.worldY -= screenDeltaY / this.state.scale
    
    this.applyTransform()
  }

  /**
   * Start inertia animation after pan gesture ends
   * 
   * INERTIA BEHAVIOR:
   * After the user releases a pan gesture, the viewport continues
   * moving with decreasing velocity until it stops. This creates
   * a "flick to scroll" feel similar to native scrolling.
   */
  startInertia(velocityX: number, velocityY: number): void {
    this.inertiaVelocityX = velocityX
    this.inertiaVelocityY = velocityY
  }

  /**
   * Update inertia animation (called every frame)
   * Returns true if still animating, false if stopped
   */
  updateInertia(): boolean {
    // Handle animated zoom
    if (this.animating) {
      this.updateAnimation()
      return true
    }
    
    // Skip if no significant velocity
    if (
      Math.abs(this.inertiaVelocityX) < this.INERTIA_THRESHOLD &&
      Math.abs(this.inertiaVelocityY) < this.INERTIA_THRESHOLD
    ) {
      this.inertiaVelocityX = 0
      this.inertiaVelocityY = 0
      return false
    }
    
    // Apply velocity
    this.state.worldX -= this.inertiaVelocityX / this.state.scale
    this.state.worldY -= this.inertiaVelocityY / this.state.scale
    
    // Apply friction
    this.inertiaVelocityX *= this.INERTIA_FRICTION
    this.inertiaVelocityY *= this.INERTIA_FRICTION
    
    this.applyTransform()
    return true
  }

  /**
   * Center the viewport on a world position
   */
  centerOn(worldX: number, worldY: number): void {
    this.state.worldX = worldX
    this.state.worldY = worldY
    this.applyTransform()
  }

  /**
   * Animate zoom to a target scale
   */
  animateZoomTo(screenX: number, screenY: number, targetScale: number, durationMs: number): void {
    // Clamp target scale
    targetScale = Math.max(this.state.minScale, Math.min(this.state.maxScale, targetScale))
    
    // Store animation state
    this.animationStartState = { ...this.state }
    this.animationTargetState = { scale: targetScale }
    this.animationStart = performance.now()
    this.animationDuration = durationMs
    this.animating = true
  }

  /**
   * Update animation state
   */
  private updateAnimation(): void {
    if (!this.animationStartState || !this.animationTargetState) {
      this.animating = false
      return
    }
    
    const elapsed = performance.now() - this.animationStart
    const progress = Math.min(1, elapsed / this.animationDuration)
    
    // Ease-out cubic
    const eased = 1 - Math.pow(1 - progress, 3)
    
    // Interpolate scale
    if (this.animationTargetState.scale !== undefined) {
      this.state.scale = this.animationStartState.scale + 
        (this.animationTargetState.scale - this.animationStartState.scale) * eased
    }
    
    this.applyTransform()
    
    if (progress >= 1) {
      this.animating = false
    }
  }

  /**
   * Apply current state to the PixiJS container
   * 
   * TRANSFORM EXPLANATION:
   * We position the container so that:
   * - The world origin (0,0) is at the center of the heart
   * - Scaling happens from the center of the screen
   * - Pan offset moves the world under the viewport
   */
  private applyTransform(): void {
    // Set scale
    this.container.scale.set(this.state.scale)
    
    // Position: center of screen minus pan offset (scaled)
    this.container.position.set(
      this.screenWidth / 2 - this.state.worldX * this.state.scale,
      this.screenHeight / 2 - this.state.worldY * this.state.scale
    )
  }

  /**
   * Handle screen resize
   */
  resize(screenWidth: number, screenHeight: number): void {
    this.screenWidth = screenWidth
    this.screenHeight = screenHeight
    this.applyTransform()
  }

  /**
   * Get current zoom scale
   */
  getScale(): number {
    return this.state.scale
  }

  /**
   * Get full viewport state (for debugging)
   */
  getState(): Readonly<ViewportState> {
    return { ...this.state }
  }
}
