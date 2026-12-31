import { describe, expect, it } from 'vitest'
import { LESSON_IDS, LESSONS, type Lesson, type LessonId } from './lessons'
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
}

describe.each(LESSON_IDS)('lesson: %s', (id) => {
  const { steps }: Lesson = LESSONS[id]

  it('has a solution for each step', () => expect(SOLUTIONS[id]).toHaveLength(steps.length))

  it.each(steps.map((step, i) => [step.title, step, SOLUTIONS[id][i]] as const))('%s', (_, { setup, task }, solution) => {
    // Whatever sound someone had before, the step must start unfinished and be possible.
    for (const before of [DEFAULT_PATCH, ...Object.values(PRESETS)]) {
      const start = merge(before, setup)
      if (solution) expect(task.done(start, start)).toBe(false)
      expect(task.done(merge(start, solution ?? {}), start)).toBe(true)
      expect(start.volume).toBe(before.volume)
    }
  })
})
