import { describe, expect, it } from 'vitest'
import { EXPLANATIONS, type Explanation } from './guide'
import { audible, DEFAULT_PATCH, merge, mixOf, type Patch } from './patch'
import { presetOf, PRESET_NAMES, PRESETS, SIMPLE_PRESETS } from './presets'
import { RANGES, toPosition, toValue, type Range } from './range'

/** Checks that every setting sits where its slider can show it. */
function expectInRange({ oscillator, second, noise, filterEnvelope, filter, envelope, lfo, volume }: Patch) {
  const values: Record<string, unknown> = { ...second, ...filterEnvelope, ...oscillator, noise, ...filter, ...envelope, ...lfo, volume }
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

  it.each(SIMPLE_PRESETS)('%s ignores the advanced settings until they’re switched on', (name) => {
    expect(presetOf(merge(PRESETS[name], { second: { level: 1 }, oscillator: { width: 0.2 }, filterEnvelope: { amount: 1 } }))).toBe(name)
    expect(presetOf(merge(PRESETS[name], { filterEnvelope: { amount: 1 }, advanced: true }))).toBeUndefined()
    expect(presetOf(merge(PRESETS[name], { second: { level: 1 }, advanced: true }))).toBeUndefined()
  })

  it('advanced ones need the advanced controls', () => {
    const advanced = PRESET_NAMES.filter((name) => !SIMPLE_PRESETS.includes(name))
    expect(advanced.length).toBeGreaterThan(0)
    for (const name of advanced) {
      expect(PRESETS[name].advanced).toBe(true)
      expect(presetOf(merge(PRESETS[name], { advanced: false }))).toBeUndefined()
    }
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

describe('the mix', () => {
  const mix = (change: Parameters<typeof merge>[1]) => mixOf(merge(DEFAULT_PATCH, { advanced: true, ...change }))
  it('is only the first oscillator until something is turned up', () => {
    expect(mix({})).toEqual({ first: 1, second: 0, noise: 0 })
    expect(mix({ advanced: false, second: { level: 1 }, noise: 1 })).toEqual({ first: 1, second: 0, noise: 0 })
  })
  it('stays about as loud', () => {
    for (const level of [0, 0.5, 1]) for (const noise of [0, 0.3, 1]) {
      const { first, second, noise: hiss } = mix({ second: { level }, noise })
      expect(Math.hypot(first, second, hiss)).toBeCloseTo(1, 10)
    }
    expect(mix({ noise: 1 }).first).toBeCloseTo(0, 10)
  })
})
