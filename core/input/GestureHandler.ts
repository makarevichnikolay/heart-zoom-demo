// core/input/GestureHandler.ts
// =============================================================================
// Gesture Handler - Unified Input Abstraction
// =============================================================================
// Normalizes mouse and touch events into a unified gesture API.
// Handles:
// - Pan (drag with mouse or single finger)
// - Zoom (mouse wheel or pinch)
// - Tap (click or touch)
// - Hover (mouse move)
// =============================================================================

import type { GestureEvent } from '~/types/canvas'

type GestureCallback = (event: GestureEvent) => void

interface TouchPoint {
  id: number
  startX: number
  startY: number
  currentX: number
  currentY: number
  startTime: number
}

/**
 * GestureHandler - Unified input handling for desktop and mobile
 * 
 * MOBILE GESTURE HANDLING:
 * 
 * Single finger:
 * - Drag → pan:move events
 * - Quick tap → tap event
 * 
 * Two fingers:
 * - Pinch → zoom event with scaleDelta
 * - Drag with pinch → simultaneous pan + zoom
 * 
 * VELOCITY TRACKING:
 * Tracks movement velocity during pan for inertia/momentum
 * when the gesture ends.
 */
export class GestureHandler {
  private canvas: HTMLCanvasElement
  private callbacks: Map<string, Set<GestureCallback>> = new Map()
  
  // Touch state
  private touches: Map<number, TouchPoint> = new Map()
  private initialPinchDistance = 0
  private isPanning = false
  
  // Mouse state
  private isMouseDown = false
  private lastMouseX = 0
  private lastMouseY = 0
  
  // Velocity tracking for inertia
  private velocityHistory: { x: number; y: number; time: number }[] = []
  private readonly VELOCITY_WINDOW_MS = 100 // Track last 100ms of movement
  
  // Tap detection
  private readonly TAP_THRESHOLD_MS = 200
  private readonly TAP_THRESHOLD_PX = 10

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.bindEvents()
  }

  /**
   * Bind all event listeners
   */
  private bindEvents(): void {
    // Touch events (mobile)
    this.canvas.addEventListener('touchstart', this.onTouchStart.bind(this), { passive: false })
    this.canvas.addEventListener('touchmove', this.onTouchMove.bind(this), { passive: false })
    this.canvas.addEventListener('touchend', this.onTouchEnd.bind(this))
    this.canvas.addEventListener('touchcancel', this.onTouchEnd.bind(this))
    
    // Mouse events (desktop)
    this.canvas.addEventListener('mousedown', this.onMouseDown.bind(this))
    this.canvas.addEventListener('mousemove', this.onMouseMove.bind(this))
    this.canvas.addEventListener('mouseup', this.onMouseUp.bind(this))
    this.canvas.addEventListener('mouseleave', this.onMouseUp.bind(this))
    this.canvas.addEventListener('wheel', this.onWheel.bind(this), { passive: false })
    
    // Prevent context menu on long press
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  // ===========================================================================
  // TOUCH EVENT HANDLERS
  // ===========================================================================

  private onTouchStart(e: TouchEvent): void {
    e.preventDefault()
    
    // Track new touches
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i]
      this.touches.set(touch.identifier, {
        id: touch.identifier,
        startX: touch.clientX,
        startY: touch.clientY,
        currentX: touch.clientX,
        currentY: touch.clientY,
        startTime: performance.now(),
      })
    }
    
    // Initialize pinch if two fingers
    if (this.touches.size === 2) {
      this.initialPinchDistance = this.getPinchDistance()
    }
    
    // Start pan tracking
    if (this.touches.size === 1 && !this.isPanning) {
      this.isPanning = true
      this.velocityHistory = []
      const touch = e.touches[0]
      this.emit('pan:start', {
        type: 'pan:start',
        screenX: touch.clientX,
        screenY: touch.clientY,
      })
    }
  }

  private onTouchMove(e: TouchEvent): void {
    e.preventDefault()
    
    // Update touch positions
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i]
      const tracked = this.touches.get(touch.identifier)
      if (tracked) {
        tracked.currentX = touch.clientX
        tracked.currentY = touch.clientY
      }
    }
    
    if (this.touches.size === 2) {
      // Pinch zoom
      const currentDistance = this.getPinchDistance()
      if (this.initialPinchDistance > 0) {
        const scaleDelta = currentDistance / this.initialPinchDistance
        const center = this.getPinchCenter()
        
        this.emit('zoom', {
          type: 'zoom',
          screenX: center.x,
          screenY: center.y,
          scaleDelta,
        })
      }
      this.initialPinchDistance = currentDistance
      
    } else if (this.touches.size === 1 && this.isPanning) {
      // Single finger pan
      const touch = e.touches[0]
      const tracked = Array.from(this.touches.values())[0]
      
      if (tracked) {
        const deltaX = touch.clientX - tracked.currentX
        const deltaY = touch.clientY - tracked.currentY
        
        // Track velocity
        this.trackVelocity(deltaX, deltaY)
        
        this.emit('pan:move', {
          type: 'pan:move',
          screenX: touch.clientX,
          screenY: touch.clientY,
          deltaX,
          deltaY,
        })
        
        tracked.currentX = touch.clientX
        tracked.currentY = touch.clientY
      }
    }
  }

  private onTouchEnd(e: TouchEvent): void {
    // Check for tap before removing touches
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i]
      const tracked = this.touches.get(touch.identifier)
      
      if (tracked) {
        const duration = performance.now() - tracked.startTime
        const distance = Math.hypot(
          touch.clientX - tracked.startX,
          touch.clientY - tracked.startY
        )
        
        // Detect tap
        if (duration < this.TAP_THRESHOLD_MS && distance < this.TAP_THRESHOLD_PX) {
          this.emit('tap', {
            type: 'tap',
            screenX: touch.clientX,
            screenY: touch.clientY,
          })
        }
        
        this.touches.delete(touch.identifier)
      }
    }
    
    // End pan if no more touches
    if (this.touches.size === 0 && this.isPanning) {
      this.isPanning = false
      const velocity = this.calculateVelocity()
      
      this.emit('pan:end', {
        type: 'pan:end',
        screenX: 0,
        screenY: 0,
        velocityX: velocity.x,
        velocityY: velocity.y,
      })
    }
    
    // Reset pinch if back to one finger
    if (this.touches.size < 2) {
      this.initialPinchDistance = 0
    }
  }

  /**
   * Calculate distance between two touch points
   */
  private getPinchDistance(): number {
    const touchArray = Array.from(this.touches.values())
    if (touchArray.length < 2) return 0
    
    return Math.hypot(
      touchArray[1].currentX - touchArray[0].currentX,
      touchArray[1].currentY - touchArray[0].currentY
    )
  }

  /**
   * Calculate center point between two touches
   */
  private getPinchCenter(): { x: number; y: number } {
    const touchArray = Array.from(this.touches.values())
    if (touchArray.length < 2) return { x: 0, y: 0 }
    
    return {
      x: (touchArray[0].currentX + touchArray[1].currentX) / 2,
      y: (touchArray[0].currentY + touchArray[1].currentY) / 2,
    }
  }

  // ===========================================================================
  // MOUSE EVENT HANDLERS
  // ===========================================================================

  private onMouseDown(e: MouseEvent): void {
    if (e.button !== 0) return // Only left click
    
    this.isMouseDown = true
    this.lastMouseX = e.clientX
    this.lastMouseY = e.clientY
    this.velocityHistory = []
    
    this.emit('pan:start', {
      type: 'pan:start',
      screenX: e.clientX,
      screenY: e.clientY,
    })
  }

  private onMouseMove(e: MouseEvent): void {
    // Always emit hover for desktop
    this.emit('hover', {
      type: 'pan:move', // Reusing type for hover position
      screenX: e.clientX,
      screenY: e.clientY,
    })
    
    if (!this.isMouseDown) return
    
    const deltaX = e.clientX - this.lastMouseX
    const deltaY = e.clientY - this.lastMouseY
    
    // Track velocity
    this.trackVelocity(deltaX, deltaY)
    
    this.emit('pan:move', {
      type: 'pan:move',
      screenX: e.clientX,
      screenY: e.clientY,
      deltaX,
      deltaY,
    })
    
    this.lastMouseX = e.clientX
    this.lastMouseY = e.clientY
  }

  private onMouseUp(e: MouseEvent): void {
    if (!this.isMouseDown) return
    
    this.isMouseDown = false
    const velocity = this.calculateVelocity()
    
    this.emit('pan:end', {
      type: 'pan:end',
      screenX: e.clientX,
      screenY: e.clientY,
      velocityX: velocity.x,
      velocityY: velocity.y,
    })
  }

  /**
   * Handle mouse wheel for zoom
   * 
   * ZOOM BEHAVIOR:
   * - Wheel up (negative deltaY) = zoom in
   * - Wheel down (positive deltaY) = zoom out
   * - Zoom is centered on cursor position
   */
  private onWheel(e: WheelEvent): void {
    e.preventDefault()
    
    // Convert wheel delta to scale factor
    // Smaller values = smoother zoom
    const scaleFactor = 0.001
    const scaleDelta = 1 - e.deltaY * scaleFactor
    
    // Clamp scale delta to reasonable range
    const clampedDelta = Math.max(0.9, Math.min(1.1, scaleDelta))
    
    this.emit('zoom', {
      type: 'zoom',
      screenX: e.clientX,
      screenY: e.clientY,
      scaleDelta: clampedDelta,
    })
  }

  // ===========================================================================
  // VELOCITY TRACKING
  // ===========================================================================

  /**
   * Track movement for velocity calculation
   */
  private trackVelocity(deltaX: number, deltaY: number): void {
    const now = performance.now()
    
    this.velocityHistory.push({ x: deltaX, y: deltaY, time: now })
    
    // Remove old entries
    while (
      this.velocityHistory.length > 0 &&
      now - this.velocityHistory[0].time > this.VELOCITY_WINDOW_MS
    ) {
      this.velocityHistory.shift()
    }
  }

  /**
   * Calculate average velocity from recent movement
   */
  private calculateVelocity(): { x: number; y: number } {
    if (this.velocityHistory.length < 2) {
      return { x: 0, y: 0 }
    }
    
    let totalX = 0
    let totalY = 0
    
    for (const entry of this.velocityHistory) {
      totalX += entry.x
      totalY += entry.y
    }
    
    // Average and scale for smooth inertia
    const count = this.velocityHistory.length
    return {
      x: (totalX / count) * 8,
      y: (totalY / count) * 8,
    }
  }

  // ===========================================================================
  // EVENT SUBSCRIPTION
  // ===========================================================================

  /**
   * Subscribe to gesture events
   */
  on(event: string, callback: GestureCallback): void {
    if (!this.callbacks.has(event)) {
      this.callbacks.set(event, new Set())
    }
    this.callbacks.get(event)!.add(callback)
  }

  /**
   * Unsubscribe from gesture events
   */
  off(event: string, callback: GestureCallback): void {
    this.callbacks.get(event)?.delete(callback)
  }

  /**
   * Emit a gesture event
   */
  private emit(event: string, data: GestureEvent): void {
    const handlers = this.callbacks.get(event)
    if (handlers) {
      for (const handler of handlers) {
        handler(data)
      }
    }
  }

  /**
   * Clean up event listeners
   */
  destroy(): void {
    this.canvas.removeEventListener('touchstart', this.onTouchStart.bind(this))
    this.canvas.removeEventListener('touchmove', this.onTouchMove.bind(this))
    this.canvas.removeEventListener('touchend', this.onTouchEnd.bind(this))
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd.bind(this))
    this.canvas.removeEventListener('mousedown', this.onMouseDown.bind(this))
    this.canvas.removeEventListener('mousemove', this.onMouseMove.bind(this))
    this.canvas.removeEventListener('mouseup', this.onMouseUp.bind(this))
    this.canvas.removeEventListener('mouseleave', this.onMouseUp.bind(this))
    this.canvas.removeEventListener('wheel', this.onWheel.bind(this))
    
    this.callbacks.clear()
    this.touches.clear()
  }
}
