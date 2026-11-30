// Shared by the CSS cover rows (fallback) and the WebGL globe rows.

// Magazine covers, newest issue first (public/covers/cover-01.webp ... cover-30.webp).
export const COVERS = Array.from(
  { length: 30 },
  (_, i) => `/covers/cover-${String(i + 1).padStart(2, '0')}.webp`,
)

// Each row starts at a different cover and alternates direction.
// duration = seconds for the row to move by PER_ROW covers.
export const ROWS = [
  { offset: 0, direction: 'left', duration: 90 },
  { offset: 15, direction: 'right', duration: 105 },
  { offset: 7, direction: 'left', duration: 95 },
  { offset: 22, direction: 'right', duration: 110 },
] as const

export const PER_ROW = 15

// Layout in CSS pixels (matches gap-6 / py-6 / pr-6 in the CSS rows).
export const ROW_GAP = 24
export const COVER_GAP = 24
export const EDGE_PAD = 24
export const COVER_ASPECT = 480 / 646
export const COVER_RADIUS = 6
