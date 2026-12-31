import { audible, mixOf, type Patch, type Waveform } from '../patch'
import { pulseHarmonic } from '../pulse'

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
  { frequency, cycles, from = 0, width = 0.5, points, filter = UNFILTERED }: {
    frequency: number
    cycles: number
    /** How far through a cycle to begin, from 0 to 1. */
    from?: number
    /** For a square wave, how much of each cycle it's up. */
    width?: number
    points: number
    filter?: (frequency: number) => Response
  },
) {
  const count = Math.max(1, Math.min(MAX_HARMONICS, Math.floor(HIGHEST_AUDIBLE / frequency)))
  const shape = Array.from({ length: points }, () => 0)
  for (let n = 1; n <= count; n++) {
    const x = (Math.PI * n) / (count + 1)
    // Fading the highest harmonics avoids drawing ripples that are only there because we stop at `count`.
    const fade = count > 1 ? Math.sin(x) / x : 1
    const pulse = waveform === 'square' && width !== 0.5
    const { sin, cos } = pulse ? pulseHarmonic(n, width) : { sin: harmonic(waveform, n), cos: 0 }
    if (sin === 0 && cos === 0) continue
    const { re, im } = filter(n * frequency)
    const a = fade * (sin * re - cos * im)
    const b = fade * (sin * im + cos * re)
    for (let i = 0; i < points; i++) {
      const phase = 2 * Math.PI * n * (from + (cycles * i) / (points - 1))
      shape[i]! += a * Math.sin(phase) + b * Math.cos(phase)
    }
  }
  return shape
}

/** Random numbers from 0 to 1 that come out the same for the same seed. */
function randoms(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/**
 * A stretch of white noise, optionally after a filter. Like any sound it can be built from
 * sine waves: here one at every frequency, equally strong, with random timing.
 */
export function noiseShape({ seconds, points, seed, filter = UNFILTERED }: {
  seconds: number
  points: number
  seed: number
  filter?: (frequency: number) => Response
}) {
  const random = randoms(seed)
  const size = points - 1
  const count = Math.floor((SAMPLE_RATE / 2) * seconds)
  // Numbers from -1 to 1 have an average power of a third, shared here between the sine waves.
  const strength = Math.sqrt(2 / 3 / count)
  // Sines faster than the points can show look like slower ones, so they can be added together first.
  const bins = Array.from({ length: size }, () => ({ re: 0, im: 0 }))
  for (let k = 1; k <= count; k++) {
    const angle = 2 * Math.PI * random()
    const { re, im } = filter(k / seconds)
    const bin = bins[k % size]!
    bin.re += strength * Math.hypot(re, im) * Math.cos(angle)
    bin.im += strength * Math.hypot(re, im) * Math.sin(angle)
  }
  const cos = Array.from({ length: size }, (_, i) => Math.cos((2 * Math.PI * i) / size))
  const sin = Array.from({ length: size }, (_, i) => Math.sin((2 * Math.PI * i) / size))
  return Array.from({ length: points }, (_, i) =>
    bins.reduce((sum, { re, im }, k) => sum + re * cos[(k * i) % size]! - im * sin[(k * i) % size]!, 0),
  )
}

/** New noise this many times a second, which is fast enough to look alive. */
const NOISE_FRAMES = 30

/** The wave going into the filter, or coming out of it: both oscillators and the noise. */
export function mixShape(patch: Patch, { note, bend = 0, cycles, points, elapsed, filter }: {
  /** The frequency of the key, in Hz. */
  note: number
  /** Cents the LFO has moved the pitch. */
  bend?: number
  /** Cycles of the key to draw. */
  cycles: number
  points: number
  /** Seconds since the note began. */
  elapsed: number
  filter?: (frequency: number) => Response
}) {
  const { oscillator, second } = audible(patch)
  const mix = mixOf(patch)
  const ratio = ({ octave, fineTune }: { octave: number; fineTune: number }) => 2 ** (octave + (fineTune + bend) / 1200)
  const shapes: [number, number[]][] = []
  if (mix.first > 1e-6) shapes.push([mix.first, waveShape(oscillator.waveform, { frequency: note * ratio(oscillator), cycles: cycles * ratio(oscillator), width: oscillator.width, points, filter })])
  if (mix.second > 1e-6) {
    // Two oscillators slightly out of tune drift apart and back together. The drawing starts where the
    // first begins a cycle, so this is where the second has got to by then. Counting cycles in groups
    // stops the drawing flipping about when the second is octaves lower.
    const apart = ratio(second) / ratio(oscillator)
    const group = 2 ** Math.max(0, oscillator.octave - second.octave)
    const cyclesSoFar = Math.floor((elapsed * note * ratio(oscillator)) / group) * group
    const from = (cyclesSoFar * apart) % 1
    shapes.push([mix.second, waveShape(second.waveform, { frequency: note * ratio(second), cycles: cycles * ratio(second), from, points, filter })])
  }
  if (mix.noise > 0) shapes.push([mix.noise, noiseShape({ seconds: cycles / note, points, seed: Math.floor(elapsed * NOISE_FRAMES), filter })])
  return Array.from({ length: points }, (_, i) => shapes.reduce((sum, [gain, shape]) => sum + gain * shape[i]!, 0))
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
