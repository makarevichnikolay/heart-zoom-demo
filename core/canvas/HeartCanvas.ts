// core/canvas/HeartCanvas.ts
// =============================================================================
// Main Canvas Controller
// =============================================================================
// This is the entry point for the PixiJS canvas. It orchestrates:
// - PixiJS Application lifecycle
// - Viewport (zoom/pan) management
// - Tile rendering and LOD
// - Gesture handling
// =============================================================================

import * as PIXI from 'pixi.js'
import { Viewport } from './Viewport'
import { TileManager } from '../tiles/TileManager'
import { GestureHandler } from '../input/GestureHandler'
import { generateHeartTiles } from '../tiles/HeartShapeGenerator'
import type { 
  CanvasConfig, 
  TileCountPreset, 
  PerformanceMetrics,
  TILE_COUNT_PRESETS 
} from '~/types/canvas'

/**
 * HeartCanvas - Main orchestrator for the interactive heart visualization
 * 
 * ARCHITECTURE OVERVIEW:
 * ┌─────────────────────────────────────────────────────────┐
 * │                    HeartCanvas                          │
 * │  - Owns PixiJS Application                              │
 * │  - Coordinates all subsystems                           │
 * └─────────────────────┬───────────────────────────────────┘
 *                       │
 *        ┌──────────────┼──────────────┐
 *        ▼              ▼              ▼
 *   Viewport      TileManager    GestureHandler
 *   (zoom/pan)    (render/LOD)   (input events)
 */
export class HeartCanvas {
  // PixiJS core
  private app: PIXI.Application | null = null
  private worldContainer: PIXI.Container | null = null
  
  // Subsystems
  private viewport: Viewport | null = null
  private tileManager: TileManager | null = null
  private gestureHandler: GestureHandler | null = null
  
  // Configuration
  private container: HTMLElement
  private config: CanvasConfig
  
  // Performance tracking
  private frameCount = 0
  private lastFpsTime = 0
  private currentFps = 60
  
  // Callbacks
  private onTileHover: ((tileId: string | null) => void) | null = null
  private onTileTap: ((tileId: string) => void) | null = null
  private onMetricsUpdate: ((metrics: PerformanceMetrics) => void) | null = null

  constructor(container: HTMLElement, config: Partial<CanvasConfig> = {}) {
    this.container = container
    this.config = {
      tileCount: 2000,  // Default: medium density
      backgroundColor: 0xf8fafc, // Tailwind slate-50
      enableInertia: true,
      enableHover: true,
      ...config,
    }
  }

  /**
   * Initialize the canvas and all subsystems
   * 
   * HOW TO CHANGE TILE COUNT:
   * Pass tileCount in config when creating HeartCanvas:
   * ```
   * const canvas = new HeartCanvas(container, { tileCount: 10000 })
   * await canvas.initialize()
   * ```
   * Or use presets:
   * ```
   * import { TILE_COUNT_PRESETS } from '~/types/canvas'
   * const canvas = new HeartCanvas(container, { 
   *   tileCount: TILE_COUNT_PRESETS.LARGE 
   * })
   * ```
   */
  async initialize(): Promise<void> {
    // Create PixiJS application with GPU-accelerated WebGL renderer
    this.app = new PIXI.Application()
    
    await this.app.init({
      // Use WebGL for GPU acceleration
      preference: 'webgl',
      
      // Fill container
      resizeTo: this.container,
      
      // Background color (Tailwind slate-50)
      backgroundColor: this.config.backgroundColor,
      
      // Anti-aliasing disabled for performance with many tiles
      antialias: false,
      
      // Match device pixel ratio for crisp rendering
      resolution: Math.min(window.devicePixelRatio, 2),
      autoDensity: true,
      
      // Power preference for better performance
      powerPreference: 'high-performance',
    })
    
    // Add canvas to DOM
    this.container.appendChild(this.app.canvas as HTMLCanvasElement)
    
    // Create world container (this gets transformed for zoom/pan)
    this.worldContainer = new PIXI.Container()
    this.worldContainer.label = 'world'
    this.app.stage.addChild(this.worldContainer)
    
    // Initialize viewport (zoom/pan controller)
    this.viewport = new Viewport(
      this.worldContainer,
      this.app.screen.width,
      this.app.screen.height
    )
    
    // Initialize tile manager
    this.tileManager = new TileManager(this.worldContainer, this.viewport)
    
    // Generate heart-shaped tiles
    const tiles = generateHeartTiles(this.config.tileCount)
    this.tileManager.setTiles(tiles)
    
    // Initialize gesture handler
    this.gestureHandler = new GestureHandler(this.app.canvas as HTMLCanvasElement)
    this.setupGestureHandlers()
    
    // Start render loop
    this.app.ticker.add(this.onFrame.bind(this))
    
    // Handle window resize
    window.addEventListener('resize', this.onResize.bind(this))
    
    // Initial render
    this.viewport.centerOn(0, 0)
    this.tileManager.updateVisibleTiles()
    
    console.log(`HeartCanvas initialized with ${this.config.tileCount} tiles`)
  }

  /**
   * Connect gesture events to viewport and tile manager
   */
  private setupGestureHandlers(): void {
    if (!this.gestureHandler || !this.viewport || !this.tileManager) return
    
    // Pan handling
    this.gestureHandler.on('pan:move', (event) => {
      this.viewport!.pan(event.deltaX ?? 0, event.deltaY ?? 0)
      this.tileManager!.scheduleUpdate()
    })
    
    // Pan end with inertia
    this.gestureHandler.on('pan:end', (event) => {
      if (this.config.enableInertia && event.velocityX !== undefined) {
        this.viewport!.startInertia(event.velocityX, event.velocityY ?? 0)
      }
    })
    
    // Zoom handling (mouse wheel or pinch)
    this.gestureHandler.on('zoom', (event) => {
      this.viewport!.zoomAt(
        event.screenX,
        event.screenY,
        event.scaleDelta ?? 1
      )
      this.tileManager!.scheduleUpdate()
    })
    
    // Tap handling (for mobile tile selection)
    this.gestureHandler.on('tap', (event) => {
      const worldPos = this.viewport!.screenToWorld(event.screenX, event.screenY)
      const tileId = this.tileManager!.getTileAtPosition(worldPos.x, worldPos.y)
      if (tileId && this.onTileTap) {
        this.onTileTap(tileId)
      }
    })
    
    // Hover handling (desktop only)
    if (this.config.enableHover) {
      this.gestureHandler.on('hover', (event) => {
        const worldPos = this.viewport!.screenToWorld(event.screenX, event.screenY)
        const tileId = this.tileManager!.getTileAtPosition(worldPos.x, worldPos.y)
        this.tileManager!.setHoveredTile(tileId)
        if (this.onTileHover) {
          this.onTileHover(tileId)
        }
      })
    }
  }

  /**
   * Main render loop - called every frame by PixiJS ticker
   * 
   * PERFORMANCE OPTIMIZATION:
   * - Only updates tiles when viewport changes (not every frame)
   * - Viewport inertia is handled here for smooth animation
   * - FPS tracking for performance monitoring
   */
  private onFrame(): void {
    // Update viewport inertia (smooth deceleration after pan)
    if (this.viewport?.updateInertia()) {
      this.tileManager?.scheduleUpdate()
    }
    
    // Track FPS
    this.frameCount++
    const now = performance.now()
    if (now - this.lastFpsTime >= 1000) {
      this.currentFps = this.frameCount
      this.frameCount = 0
      this.lastFpsTime = now
      
      // Emit metrics if callback is set
      if (this.onMetricsUpdate) {
        this.onMetricsUpdate(this.getPerformanceMetrics())
      }
    }
  }

  /**
   * Handle window resize
   */
  private onResize(): void {
    if (!this.app || !this.viewport) return
    
    this.viewport.resize(this.app.screen.width, this.app.screen.height)
    this.tileManager?.scheduleUpdate()
  }

  /**
   * Get current performance metrics
   */
  getPerformanceMetrics(): PerformanceMetrics {
    return {
      fps: this.currentFps,
      frameTime: 1000 / this.currentFps,
      visibleTiles: this.tileManager?.getVisibleTileCount() ?? 0,
      totalTiles: this.config.tileCount,
      currentLOD: this.tileManager?.getCurrentLOD() ?? 0,
    }
  }

  /**
   * Set callback for tile hover events
   */
  setOnTileHover(callback: (tileId: string | null) => void): void {
    this.onTileHover = callback
  }

  /**
   * Set callback for tile tap events
   */
  setOnTileTap(callback: (tileId: string) => void): void {
    this.onTileTap = callback
  }

  /**
   * Set callback for performance metrics updates
   */
  setOnMetricsUpdate(callback: (metrics: PerformanceMetrics) => void): void {
    this.onMetricsUpdate = callback
  }

  /**
   * Programmatically zoom to a specific scale
   */
  zoomTo(scale: number, animate = true): void {
    if (!this.viewport || !this.app) return
    
    const centerX = this.app.screen.width / 2
    const centerY = this.app.screen.height / 2
    
    if (animate) {
      this.viewport.animateZoomTo(centerX, centerY, scale, 300)
    } else {
      const currentScale = this.viewport.getScale()
      this.viewport.zoomAt(centerX, centerY, scale / currentScale)
    }
    this.tileManager?.scheduleUpdate()
  }

  /**
   * Get current zoom scale
   */
  getScale(): number {
    return this.viewport?.getScale() ?? 1
  }

  /**
   * Clean up all resources
   */
  destroy(): void {
    // Remove event listeners
    window.removeEventListener('resize', this.onResize.bind(this))
    
    // Destroy subsystems
    this.gestureHandler?.destroy()
    this.tileManager?.destroy()
    
    // Destroy PixiJS application
    if (this.app) {
      this.app.destroy(true, { children: true, texture: true })
      this.app = null
    }
    
    this.worldContainer = null
    this.viewport = null
    this.tileManager = null
    this.gestureHandler = null
    
    console.log('HeartCanvas destroyed')
  }
}
