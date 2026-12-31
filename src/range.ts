/** The span of a slider, and how its travel maps to a value. */
export interface Range {
  min: number
  max: number
  /** Number of steps along the slider. */
  steps: number
  /** Log suits pitch and time, where doubling is what sounds like an even step. */
  curve: 'linear' | 'log'
  format(value: number): string
}

export function toValue({ min, max, steps, curve }: Range, position: number) {
  const travel = position / steps
  return curve === 'log' ? min * (max / min) ** travel : min + (max - min) * travel
}

/** How far along the slider a value is, from 0 to 1. */
export const travelOf = ({ min, max, curve }: Range, value: number) =>
  curve === 'log' ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min)

export const toPosition = (range: Range, value: number) => Math.round(travelOf(range, value) * range.steps)

const seconds = (v: number) => (v < 0.9995 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(1)} s`)
const percent = (v: number) => `${Math.round(v * 100)}%`
const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`)
const time = (min: number, max: number): Range => ({ min, max, steps: 200, curve: 'log', format: seconds })
const level: Range = { min: 0, max: 1, steps: 100, curve: 'linear', format: percent }

export const RANGES = {
  octave: { min: -2, max: 2, steps: 4, curve: 'linear', format: signed },
  fineTune: { min: -50, max: 50, steps: 100, curve: 'linear', format: (v) => `${signed(Math.round(v))} cents` },
  cutoff: {
    min: 60, max: 16000, steps: 200, curve: 'log',
    format: (v) => (v < 999.5 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`),
  },
  resonance: { min: 0, max: 20, steps: 40, curve: 'linear', format: (v) => `${v} dB` },
  attack: time(0.005, 2),
  decay: time(0.02, 2),
  sustain: level,
  release: time(0.02, 3),
  rate: { min: 0.1, max: 12, steps: 200, curve: 'log', format: (v) => `${v.toFixed(1)} Hz` },
  depth: level,
  volume: level,
  level,
  noise: level,
  // Past halfway a pulse is the same shape upside down, which sounds the same.
  width: { min: 0.05, max: 0.5, steps: 45, curve: 'linear', format: percent },
  amount: { min: -1, max: 1, steps: 200, curve: 'linear', format: (v) => (v > 0.0005 ? `+${percent(v)}` : percent(v)) },
} satisfies Record<string, Range>
