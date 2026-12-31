import { describe, expect, it } from 'vitest'
import { CHALLENGE_IDS, CHALLENGES, soundsOf, type Challenge } from './challenges'
import { differences, likeness } from './compare'
import { DEFAULT_PATCH, merge, type Change, type Patch } from './patch'
import { RANGES, toPosition, toValue } from './range'

describe('challenges', () => {
  it.each(CHALLENGE_IDS)('%s starts well off, and can be matched with the sliders', (id) => {
    const challenge: Challenge = CHALLENGES[id]
    const { start, target } = soundsOf(challenge, merge(DEFAULT_PATCH, { volume: 0.3 }))
    expect(start.volume).toBe(0.3)
    expect(likeness(start, target)).toBeLessThan(60)
    expect(likeness(target, target)).toBe(100)

    // Every change is needed, and each one brings the sound closer.
    const changes = Object.entries(challenge.target).flatMap(([section, settings]) =>
      Object.entries(settings).map(([key, value]) => ({ [section]: { [key]: value } }) as Change),
    )
    expect(differences(start, target)).toHaveLength(changes.length)
    let score = likeness(start, target)
    changes.reduce<Patch>((patch, change) => {
      const next = merge(patch, change)
      expect(likeness(next, target)).toBeGreaterThan(score)
      score = likeness(next, target)
      return next
    }, start)
    expect(score).toBe(100)

    for (const [key, range] of Object.entries(RANGES)) {
      const value = Object.values(challenge.target).map((s) => (s as Record<string, unknown>)[key]).find((v) => typeof v === 'number')
      if (value === undefined) continue
      expect(value).toBeGreaterThanOrEqual(range.min)
      expect(value).toBeLessThanOrEqual(range.max)
      expect(toValue(range, toPosition(range, value)) / (value || 1)).toBeCloseTo(value ? 1 : 0, 1)
    }
  })
})

describe('comparing sounds', () => {
  const score = (from: Change, to: Change = {}) => likeness(merge(DEFAULT_PATCH, from), merge(DEFAULT_PATCH, to))
  const first = (from: Change, to: Change = {}) => differences(merge(DEFAULT_PATCH, from), merge(DEFAULT_PATCH, to))[0]

  it('ignores what can’t be heard', () => {
    expect(score({ volume: 0 })).toBe(100)
    expect(score({ lfo: { rate: 12, target: 'volume' } })).toBe(100)
    expect(score({ lfo: { depth: 1 }, bypass: { lfo: true } })).toBe(100)
    expect(score({ envelope: { sustain: 1, decay: 2 } }, { envelope: { sustain: 1 } })).toBe(100)
    expect(score({ envelope: { attack: 0.005 } }, { envelope: { attack: 0.02 } })).toBe(100)
    expect(score({ filter: { cutoff: 2150 } })).toBe(100)
  })

  it('notices what can', () => {
    for (const change of [
      { oscillator: { octave: 1 } },
      { oscillator: { fineTune: 30 } },
      { filter: { type: 'highpass' } },
      { filter: { cutoff: 4000 } },
      { bypass: { filter: true } },
      { bypass: { amplifier: true } },
      { lfo: { depth: 0.3 } },
    ] satisfies Change[]) expect(score(change), JSON.stringify(change)).toBeLessThan(95)
  })

  it('gets closer all the way to the answer', () => {
    const scores = [200, 400, 800, 1100, 2000].map((cutoff) => score({ filter: { cutoff } }))
    expect(scores).toEqual([...new Set(scores)].sort((a, b) => a - b))
  })

  it('says which way to go', () => {
    expect(first({ filter: { cutoff: 9000 } })).toMatchObject({ topic: 'cutoff', stage: 'filter', advice: 'Cutoff is too high.' })
    expect(first({ envelope: { release: 0.05 } }, { envelope: { release: 2 } })).toMatchObject({ advice: 'Release is too low.' })
    const bypassed: Patch = merge(DEFAULT_PATCH, { bypass: { filter: true } })
    expect(differences(bypassed, DEFAULT_PATCH)[0]).toMatchObject({ topic: 'bypassFilter' })
  })
})
