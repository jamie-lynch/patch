import { describe, expect, it } from 'vitest'
import { LESSON_IDS, LESSONS, startingSound, type Lesson, type LessonId } from './lessons'
import { DEFAULT_PATCH, merge, type Change } from './patch'
import { PRESETS } from './presets'

/** A change that should finish each step. Steps with none only ask for a key. */
const SOLUTIONS: Record<LessonId, (Change | null)[]> = {
  waves: [null, { oscillator: { octave: 1 } }, { volume: 0.3 }, { oscillator: { waveform: 'square' } }],
  harmonics: [
    null,
    { oscillator: { waveform: 'sawtooth' } },
    { oscillator: { waveform: 'square' } },
    { oscillator: { waveform: 'triangle' } },
    { filter: { cutoff: 300 } },
  ],
  filter: [
    { filter: { cutoff: 500 } },
    { filter: { type: 'highpass' } },
    { filter: { type: 'bandpass' } },
    { filter: { resonance: 15 } },
    { filter: { cutoff: 4000 } },
  ],
  envelope: [
    null,
    { envelope: { attack: 0.8 } },
    { envelope: { sustain: 0.2 } },
    { envelope: { sustain: 0 } },
    { envelope: { release: 1.5 } },
    { envelope: { attack: 0.8, sustain: 0.8, release: 1.5 } },
  ],
  lfo: [
    { lfo: { depth: 0.5 } },
    { lfo: { target: 'filter' } },
    { lfo: { rate: 0.3 } },
    { lfo: { target: 'volume' } },
    { lfo: { depth: 0.15 } },
  ],
  bass: [
    { oscillator: { octave: -2 } },
    { oscillator: { waveform: 'square' } },
    { filter: { cutoff: 700 } },
    { envelope: { attack: 0.01, release: 0.2 } },
    { envelope: { sustain: 0.4 } },
    { filter: { resonance: 13 } },
  ],
  pair: [
    { second: { level: 0.8 } },
    { second: { fineTune: -10 } },
    { second: { fineTune: 40 } },
    { second: { octave: -1 } },
    { second: { waveform: 'square' } },
  ],
  pluck: [
    { filterEnvelope: { amount: 0.5 } },
    { filterEnvelope: { decay: 0.2 } },
    { filter: { resonance: 15 } },
    { envelope: { sustain: 0 } },
    { second: { level: 0.6 } },
    { noise: 0.1 },
  ],
}

describe.each(LESSON_IDS)('lesson: %s', (id) => {
  const { steps }: Lesson = LESSONS[id]

  it('has a solution for each step', () => expect(SOLUTIONS[id]).toHaveLength(steps.length))

  it.each(steps.map((step, i) => [step.title, step, SOLUTIONS[id][i]] as const))('%s', (_, step, solution) => {
    // Whatever sound someone had before, the step must start unfinished and be possible.
    for (const before of [DEFAULT_PATCH, ...Object.values(PRESETS)]) {
      const { task } = step
      const start = startingSound(step, before)
      if (solution) expect(task.done(start, start)).toBe(false)
      expect(task.done(merge(start, solution ?? {}), start)).toBe(true)
      expect(start.volume).toBe(before.volume)
    }
  })
})

describe('building the bass', () => {
  const { steps }: Lesson = LESSONS.bass

  it('keeps your choices from one step to the next', () => {
    let patch = DEFAULT_PATCH
    steps.forEach((step, i) => {
      patch = merge(startingSound(step, patch), SOLUTIONS.bass[i] ?? {})
    })
    expect(patch).toMatchObject({
      oscillator: { waveform: 'square', octave: -2 },
      filter: { cutoff: 700, resonance: 13 },
      envelope: { attack: 0.01, sustain: 0.4, release: 0.2 },
    })
  })

  it('fills in steps you skip', () => {
    const skipped = steps.reduce((patch, step) => startingSound(step, patch), DEFAULT_PATCH)
    expect(skipped).toMatchObject({ oscillator: { waveform: 'sawtooth', octave: -2 }, filter: { cutoff: 500 }, envelope: { attack: 0.005, sustain: 0.5 } })
  })
})

describe('building the plucky bass', () => {
  const { steps }: Lesson = LESSONS.pluck

  it('keeps your choices from one step to the next', () => {
    let patch = DEFAULT_PATCH
    steps.forEach((step, i) => {
      patch = merge(startingSound(step, patch), SOLUTIONS.pluck[i] ?? {})
    })
    expect(patch).toMatchObject({
      advanced: true,
      noise: 0.1,
      filter: { resonance: 15 },
      filterEnvelope: { amount: 0.5, decay: 0.2 },
      envelope: { sustain: 0 },
      second: { level: 0.6 },
    })
  })

  it('fills in steps you skip', () => {
    const skipped = steps.reduce((patch, step) => startingSound(step, patch), DEFAULT_PATCH)
    expect(skipped).toMatchObject({ filter: { resonance: 12 }, filterEnvelope: { amount: 0.6, decay: 0.18 }, envelope: { sustain: 0.1 }, second: { level: 0.7 } })
  })
})
