# Heart Canvas Prototype

An interactive canvas prototype demonstrating buttery-smooth zoom and pan with 10,000+ tiles arranged in a heart shape. Built with **Nuxt.js 3**, **TypeScript**, **TailwindCSS**, and **PixiJS 8**.

![Prototype Demo](https://via.placeholder.com/800x400?text=Heart+Canvas+Prototype)

## 🎯 Purpose

This prototype proves:
- **60 FPS** performance with 10k+ tiles
- **Smooth zoom** via mouse wheel and pinch gestures
- **Smooth pan** via drag with inertia
- **Progressive LOD** (Level of Detail) based on zoom scale
- **Mobile-first** gesture support

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📐 How to Change Tile Count

### Option 1: Header Dropdown
Use the "Tiles" dropdown in the header to select a preset:
- **Small (500)** - For testing/development
- **Medium (2,000)** - Default, moderate density
- **Large (10,000)** - Full production target

### Option 2: Code Configuration

```typescript
// In stores/canvas.ts, change the default:
const tileCount = ref<TileCountPreset>(TILE_COUNT_PRESETS.LARGE) // 10,000 tiles

// Or programmatically:
import { useCanvasStore } from '~/stores/canvas'
const canvasStore = useCanvasStore()
canvasStore.setTileCount(10000)
```

### Option 3: Direct in Component

```vue
<template>
  <CanvasContainer :tile-count="10000" />
</template>
```

---

## 🔍 How Zoom Scale Maps to Visual Detail (LOD)

The canvas uses **4 Levels of Detail** that automatically switch based on zoom scale:

| LOD | Scale Range | Visual | Performance |
|-----|-------------|--------|-------------|
| **0** | `< 0.15` | Colored dots (4×4px) | Maximum (10k+ @ 60fps) |
| **1** | `0.15 – 0.5` | Small rectangles | High |
| **2** | `0.5 – 1.5` | Post-it shape + truncated text | Medium |
| **3** | `> 1.5` | Full detail: shadow, text, author | Lower (but fewer visible) |

### LOD Thresholds (with Hysteresis)

```typescript
// In core/tiles/TileManager.ts
private readonly LOD_THRESHOLDS = {
  // Upgrade when zooming IN (higher scale)
  up: [0.17, 0.55, 1.6],
  
  // Downgrade when zooming OUT (lower scale)
  // Slightly lower to prevent flickering
  down: [0.13, 0.45, 1.4],
}
```

**Hysteresis** prevents rapid LOD switching when the scale hovers near a threshold.

---

## ⚡ Performance Optimizations Explained

### 1. Viewport Culling

Only tiles visible in the current viewport are rendered. With 10k tiles, typically only 100-500 are visible at once.

```typescript
// core/tiles/TileManager.ts
updateVisibleTiles() {
  const bounds = this.viewport.getWorldBounds()
  const visibleIds = this.spatialIndex.query(bounds) // O(1) average
  // Only render these tiles
}
```

### 2. Spatial Indexing (Grid-Based)

A grid-based spatial index provides O(1) average-case queries for visible tiles.

```typescript
// core/spatial/SpatialIndex.ts
query(bounds: ViewportBounds): Set<string> {
  // Find grid cells that intersect viewport
  // Return all tile IDs in those cells
  // Much faster than checking all 10k tiles
}
```

### 3. ParticleContainer for Low-LOD

PixiJS `ParticleContainer` batches thousands of simple sprites into a single draw call:

```typescript
// LOD 0 and 1 use ParticleContainer
this.lod0Container = new PIXI.ParticleContainer({
  dynamicProperties: {
    position: true,
    tint: true,
    scale: false,
    rotation: false,
  },
})
```

### 4. Update Throttling

Multiple zoom/pan events in the same frame result in only one visibility update:

```typescript
scheduleUpdate(): void {
  if (this.updateScheduled) return
  this.updateScheduled = true
  requestAnimationFrame(() => {
    this.updateVisibleTiles()
    this.updateScheduled = false
  })
}
```

### 5. Object Reuse

Tiles are hidden rather than destroyed when scrolling, allowing reuse when they become visible again.

---

## 📱 Mobile Gesture Handling

### Touch Events

| Gesture | Action |
|---------|--------|
| **Single finger drag** | Pan the canvas |
| **Pinch (2 fingers)** | Zoom in/out |
| **Tap** | Select tile (show info) |
| **Release after drag** | Inertia continues movement |

### Velocity Tracking for Inertia

```typescript
// core/input/GestureHandler.ts
private trackVelocity(deltaX: number, deltaY: number): void {
  // Track movement over last 100ms
  // Calculate average velocity on release
  // Apply to viewport with friction decay
}
```

---

## 🏗 Project Structure

```
heart-canvas/
├── core/                    # PixiJS engine (framework-agnostic)
│   ├── canvas/
│   │   ├── HeartCanvas.ts   # Main controller
│   │   └── Viewport.ts      # Zoom/pan logic
│   ├── tiles/
│   │   ├── TileManager.ts   # Visibility & LOD
│   │   ├── TileRenderer.ts  # Display object factory
│   │   └── HeartShapeGenerator.ts
│   ├── spatial/
│   │   └── SpatialIndex.ts  # Grid-based culling
│   └── input/
│       └── GestureHandler.ts # Mouse/touch abstraction
│
├── composables/
│   └── useCanvas.ts         # Vue ↔ PixiJS bridge
│
├── stores/
│   └── canvas.ts            # Pinia state
│
├── components/
│   ├── canvas/
│   │   └── CanvasContainer.vue  # ClientOnly wrapper
│   └── ui/
│       └── AppHeader.vue    # Header with controls
│
├── types/
│   └── canvas.ts            # TypeScript definitions
│
└── app.vue                  # Main entry point
```

### Key Design Principle

The `core/` directory is **framework-agnostic**. It contains pure TypeScript classes with no Vue dependencies, making it:
- Testable in isolation
- Portable to React/Svelte if needed
- Clean separation of concerns

---

## 🎮 Controls

### Desktop
- **Mouse wheel**: Zoom in/out (centered on cursor)
- **Click + drag**: Pan
- **Hover**: Highlight tile

### Mobile
- **Pinch**: Zoom in/out
- **Drag**: Pan
- **Tap**: Select tile

### UI Controls
- **+/−/⊡ buttons**: Zoom in/out/reset
- **Tiles dropdown**: Change tile count
- **📊 button**: Toggle debug overlay

---

## 📊 Debug Overlay

The debug overlay (bottom-left) shows:
- **FPS**: Current frame rate (green ≥55, yellow ≥30, red <30)
- **Frame**: Frame time in milliseconds
- **Visible**: Number of tiles currently rendered
- **Total**: Total tile count
- **LOD**: Current detail level (Dots/Rects/Medium/Full)

---

## 🔧 Configuration

### Canvas Config (`core/canvas/HeartCanvas.ts`)

```typescript
this.config = {
  tileCount: 2000,           // Number of tiles
  backgroundColor: 0xf8fafc, // Tailwind slate-50
  enableInertia: true,       // Pan momentum
  enableHover: true,         // Tile hover highlight
}
```

### Viewport Config (`core/canvas/Viewport.ts`)

```typescript
this.state = {
  scale: 0.5,      // Initial zoom (fits heart in view)
  minScale: 0.05,  // Maximum zoom out
  maxScale: 8,     // Maximum zoom in
}
```

---

## 🧪 Testing

```bash
# Type checking (requires vue-tsc)
npm run typecheck

# Lint
npm run lint
```

---

## 📄 License

Prototype code for demonstration purposes.
