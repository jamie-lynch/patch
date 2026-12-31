import { describe, expect, it } from 'vitest'
import { EXPLANATIONS, type Explanation } from './guide'
import { audible, DEFAULT_PATCH, merge, type Patch } from './patch'
import { presetOf, PRESET_NAMES, PRESETS } from './presets'
import { RANGES, toPosition, toValue, type Range } from './range'

/** Checks that every setting sits where its slider can show it. */
function expectInRange({ oscillator, filter, envelope, lfo, volume }: Patch) {
  const values: Record<string, unknown> = { ...oscillator, ...filter, ...envelope, ...lfo, volume }
  for (const [name, range] of Object.entries(RANGES) as [string, Range][]) {
    const value = values[name] as number
    expect(value, name).toBeGreaterThanOrEqual(range.min)
    expect(value, name).toBeLessThanOrEqual(range.max)
    // Within a couple of percent of a step the slider can reach.
    expect(Math.abs(toValue(range, toPosition(range, value)) - value), name).toBeLessThanOrEqual(0.02 * Math.abs(value) + 1e-9)
  }
}

describe('presets', () => {
  it.each(PRESET_NAMES)('%s fits the sliders and is recognised', (name) => {
    expectInRange(PRESETS[name])
    expect(presetOf(PRESETS[name])).toBe(name)
    expect(presetOf(merge(PRESETS[name], { volume: 0.1, bypass: { filter: true } }))).toBe(name)
    expect(presetOf(merge(PRESETS[name], { filter: { cutoff: 4321 } }))).toBeUndefined()
  })
})

describe('explanations', () => {
  it.each(Object.entries(EXPLANATIONS) as [string, Explanation][])('%s has a demo that changes something', (_, { tryThis }) => {
    for (const preset of Object.values(PRESETS)) {
      const patches = tryThis.steps.map((step) => merge(preset, step))
      patches.forEach(expectInRange)
      if (patches.length > 1) expect(new Set(patches.map((p) => JSON.stringify(p))).size).toBe(patches.length)
    }
    expect(tryThis.steps.length).toBeGreaterThan(0)
  })
})

it('audible applies the amplifier and LFO bypasses', () => {
  const patch = merge(DEFAULT_PATCH, { lfo: { depth: 1 }, bypass: { amplifier: true, lfo: true } })
  expect(audible(patch)).toMatchObject({ envelope: { sustain: 1 }, lfo: { depth: 0 } })
  expect(audible(DEFAULT_PATCH)).toEqual(DEFAULT_PATCH)
})
