import { describe, expect, it } from 'vitest'
import { DEFAULT_PATCH } from './patch'
import { RANGES, toPosition, toValue, type Range } from './range'

describe('ranges', () => {
  it.each(Object.entries(RANGES) as [string, Range][])('%s reaches both ends and round-trips', (_, range) => {
    expect(toValue(range, 0)).toBeCloseTo(range.min)
    expect(toValue(range, range.steps)).toBeCloseTo(range.max)
    for (let position = 0; position <= range.steps; position++) {
      expect(toPosition(range, toValue(range, position))).toBe(position)
    }
  })

  it('covers every default setting', () => {
    const { oscillator, filter, envelope, lfo, volume } = DEFAULT_PATCH
    const values: Record<string, unknown> = { ...DEFAULT_PATCH.second, ...DEFAULT_PATCH.filterEnvelope, noise: DEFAULT_PATCH.noise, ...oscillator, ...filter, ...envelope, ...lfo, volume }
    for (const [name, range] of Object.entries(RANGES)) {
      expect(values[name], name).toBeGreaterThanOrEqual(range.min)
      expect(values[name], name).toBeLessThanOrEqual(range.max)
    }
  })

  it('formats readable values', () => {
    expect(RANGES.cutoff.format(440)).toBe('440 Hz')
    expect(RANGES.cutoff.format(2000)).toBe('2.0 kHz')
    expect(RANGES.attack.format(0.01)).toBe('10 ms')
    expect(RANGES.release.format(1.5)).toBe('1.5 s')
    expect(RANGES.octave.format(1)).toBe('+1')
  })
})
