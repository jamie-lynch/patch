import type { Patch, Waveform } from '../patch'

const SAMPLE_RATE = 48000
const HIGHEST_AUDIBLE = 20000
const MAX_HARMONICS = 64

/** How a filter changes one frequency. The imaginary part shifts it in time. */
interface Response {
  re: number
  im: number
}

/**
 * Works out what a BiquadFilterNode does to each frequency, using the formulas from the
 * Web Audio specification.
 */
export function filterResponse({ type, resonance }: Patch['filter'], cutoff: number) {
  const w0 = (2 * Math.PI * Math.min(cutoff, SAMPLE_RATE * 0.499)) / SAMPLE_RATE
  const cos = Math.cos(w0)
  const alpha = Math.sin(w0) / (2 * 10 ** (resonance / 20))
  const b = {
    lowpass: [(1 - cos) / 2, 1 - cos, (1 - cos) / 2],
    highpass: [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2],
    bandpass: [alpha, 0, -alpha],
  }[type] as [number, number, number]
  const a = [1 + alpha, -2 * cos, 1 - alpha] as const

  return (frequency: number): Response => {
    const w = (2 * Math.PI * frequency) / SAMPLE_RATE
    const at = ([c0, c1, c2]: readonly [number, number, number]) => ({
      re: c0 + c1 * Math.cos(w) + c2 * Math.cos(2 * w),
      im: -c1 * Math.sin(w) - c2 * Math.sin(2 * w),
    })
    const top = at(b)
    const bottom = at(a)
    const size = bottom.re ** 2 + bottom.im ** 2
    return {
      re: (top.re * bottom.re + top.im * bottom.im) / size,
      im: (top.im * bottom.re - top.re * bottom.im) / size,
    }
  }
}

export const decibels = ({ re, im }: Response) => 20 * Math.log10(Math.hypot(re, im) + 1e-9)

/** Every waveform is a stack of sine waves. This is how strong the nth one is. */
export function harmonic(waveform: Waveform, n: number) {
  if (waveform === 'sine') return n === 1 ? 1 : 0
  if (waveform === 'sawtooth') return ((n % 2 ? 1 : -1) * 2) / (Math.PI * n)
  if (n % 2 === 0) return 0
  if (waveform === 'square') return 4 / (Math.PI * n)
  return ((n % 4 === 1 ? 1 : -1) * 8) / (Math.PI * n) ** 2
}

const UNFILTERED = (): Response => ({ re: 1, im: 0 })

/** The shape of a wave over some number of cycles, optionally after a filter. */
export function waveShape(
  waveform: Waveform,
  { frequency, cycles, points, filter = UNFILTERED }: {
    frequency: number
    cycles: number
    points: number
    filter?: (frequency: number) => Response
  },
) {
  const count = Math.max(1, Math.min(MAX_HARMONICS, Math.floor(HIGHEST_AUDIBLE / frequency)))
  const shape = Array.from({ length: points }, () => 0)
  for (let n = 1; n <= count; n++) {
    const x = (Math.PI * n) / (count + 1)
    // Fading the highest harmonics avoids drawing ripples that are only there because we stop at `count`.
    const strength = harmonic(waveform, n) * (count > 1 ? Math.sin(x) / x : 1)
    if (strength === 0) continue
    const { re, im } = filter(n * frequency)
    for (let i = 0; i < points; i++) {
      const phase = (2 * Math.PI * n * cycles * i) / (points - 1)
      shape[i]! += strength * (re * Math.sin(phase) + im * Math.cos(phase))
    }
  }
  return shape
}

/** Shrinks a wave that is too big for its screen, but never enlarges a quiet one. */
export function fit(shape: number[], limit = 1) {
  const peak = shape.reduce((max, y) => Math.max(max, Math.abs(y)), 0)
  return peak > limit ? shape.map((y) => (y * limit) / peak) : shape
}

/** Where the wave first crosses zero going up, so a live wave stands still on screen. */
export function findTrigger(samples: ArrayLike<number>, limit: number) {
  for (let i = 1; i < limit; i++) if (samples[i - 1]! < 0 && samples[i]! >= 0) return i
  return 0
}
