/**
 * The nth sine and cosine in a pulse that is up for this much of each cycle. At a half it's a square.
 * The steady part is left out, because it's silent and browsers remove it.
 */
export const pulseHarmonic = (n: number, width: number) => ({
  sin: (2 / (Math.PI * n)) * (1 - Math.cos(2 * Math.PI * n * width)),
  cos: (2 / (Math.PI * n)) * Math.sin(2 * Math.PI * n * width),
})
