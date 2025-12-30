// core/tiles/HeartShapeGenerator.ts
// =============================================================================
// Heart Shape Generator
// =============================================================================
// Generates tile positions arranged in a heart shape.
// Uses parametric heart equation to determine valid positions.
// =============================================================================

import type { TileData, TilePosition } from '~/types/canvas'

/**
 * Heart shape parametric equations:
 * x(t) = 16 * sin³(t)
 * y(t) = 13 * cos(t) - 5 * cos(2t) - 2 * cos(3t) - cos(4t)
 * 
 * We scale this to create a heart of appropriate size for the number of tiles.
 */

// Sample messages for demo tiles
const SAMPLE_MESSAGES = [
  "Love you forever! ❤️",
  "Best mom in the world",
  "Happy Anniversary!",
  "Thank you for everything",
  "You mean the world to me",
  "Forever grateful",
  "My heart belongs to you",
  "Together forever",
  "You're my sunshine",
  "Always in my heart",
  "Thinking of you",
  "Miss you so much",
  "You're amazing!",
  "Love conquers all",
  "Soul mates forever",
  "My better half",
  "True love never dies",
  "You complete me",
  "Forever yours",
  "Heart and soul",
]

const SAMPLE_AUTHORS = [
  "Sarah", "Michael", "Emma", "James", "Olivia",
  "William", "Sophia", "Benjamin", "Isabella", "Lucas",
  "Mia", "Henry", "Charlotte", "Alexander", "Amelia",
  "Daniel", "Harper", "Matthew", "Evelyn", "David",
]

/**
 * Check if a point is inside the heart shape
 * Uses a different formulation for easier inside/outside testing
 */
function isInsideHeart(x: number, y: number, scale: number): boolean {
  // Normalize coordinates
  const nx = x / scale
  const ny = -y / scale // Flip Y (canvas Y is inverted)
  
  // Heart implicit equation: (x² + y² - 1)³ - x²y³ < 0
  const x2 = nx * nx
  const y2 = ny * ny
  const y3 = y2 * ny
  
  const term = x2 + y2 - 1
  const result = term * term * term - x2 * y3
  
  return result < 0
}

/**
 * Generate tiles arranged in a heart shape
 * 
 * HOW TO CHANGE TILE COUNT:
 * Simply pass a different number to this function.
 * The grid density automatically adjusts to fit the heart.
 * 
 * @param count Number of tiles to generate (500, 2000, or 10000)
 */
export function generateHeartTiles(count: number): TileData[] {
  const tiles: TileData[] = []
  
  // Calculate heart size based on tile count
  // More tiles = larger heart to maintain reasonable tile size
  const heartScale = Math.sqrt(count) * 8
  
  // Tile size (in world units)
  const tileWidth = 80
  const tileHeight = 60
  const gapX = 10
  const gapY = 10
  
  // Grid spacing
  const spacingX = tileWidth + gapX
  const spacingY = tileHeight + gapY
  
  // Calculate grid bounds to cover the heart
  const gridHalfWidth = Math.ceil(heartScale * 1.2 / spacingX)
  const gridHalfHeight = Math.ceil(heartScale * 1.4 / spacingY)
  
  // Collect all valid positions inside the heart
  const validPositions: { x: number; y: number }[] = []
  
  for (let gridY = -gridHalfHeight; gridY <= gridHalfHeight; gridY++) {
    for (let gridX = -gridHalfWidth; gridX <= gridHalfWidth; gridX++) {
      const worldX = gridX * spacingX
      const worldY = gridY * spacingY + heartScale * 0.15 // Offset to center heart
      
      if (isInsideHeart(worldX, worldY, heartScale)) {
        validPositions.push({ x: worldX, y: worldY })
      }
    }
  }
  
  // If we have more valid positions than needed, randomly select
  // If we have fewer, we'll use all of them
  const shuffled = shuffleArray(validPositions)
  const selectedPositions = shuffled.slice(0, count)
  
  // Create tiles at selected positions
  for (let i = 0; i < selectedPositions.length; i++) {
    const pos = selectedPositions[i]
    
    // Determine tier (weighted distribution)
    const tierRoll = Math.random()
    let tier: 'free' | 'premium' | 'featured'
    if (tierRoll < 0.7) {
      tier = 'free'
    } else if (tierRoll < 0.9) {
      tier = 'premium'
    } else {
      tier = 'featured'
    }
    
    // Add some position jitter for organic feel
    const jitterX = (Math.random() - 0.5) * 8
    const jitterY = (Math.random() - 0.5) * 8
    
    const tile: TileData = {
      id: `tile-${i}`,
      message: SAMPLE_MESSAGES[i % SAMPLE_MESSAGES.length],
      author: SAMPLE_AUTHORS[i % SAMPLE_AUTHORS.length],
      tier,
      color: getTierColor(tier),
      position: {
        x: pos.x + jitterX,
        y: pos.y + jitterY,
        width: tileWidth,
        height: tileHeight,
      },
    }
    
    tiles.push(tile)
  }
  
  console.log(`Generated ${tiles.length} tiles (requested: ${count}, valid positions: ${validPositions.length})`)
  
  return tiles
}

/**
 * Get color for tier
 */
function getTierColor(tier: 'free' | 'premium' | 'featured'): string {
  switch (tier) {
    case 'free': return '#fef3c7'
    case 'premium': return '#fce7f3'
    case 'featured': return '#dbeafe'
  }
}

/**
 * Fisher-Yates shuffle
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = result[i]
    result[i] = result[j]
    result[j] = temp
  }
  return result
}
