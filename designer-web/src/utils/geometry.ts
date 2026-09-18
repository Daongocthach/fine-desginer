export const clamp = (value, min, max) => Math.min(Math.max(value, min), max)
export const snapToGrid = (value, gridSize = 10) => Math.round(value / gridSize) * gridSize
