import type { Stage, Topic } from './guide'
import { audible, type Patch } from './patch'
import { RANGES, travelOf, type Range } from './range'

/** One control that makes two sounds differ. */
export interface Difference {
  topic: Topic
  stage: Stage
  /** From just noticeable, above 0, to completely different, at 1. */
  size: number
  /** What to do about it. */
  advice: string
}

/**
 * How far apart two settings can be, as a share of the slider. Closer than `near` they sound
 * about the same, and from `far` on they couldn't be more different.
 */
const TOLERANCE = {
  octave: { near: 0, far: 0.25 },
  fineTune: { near: 0.08, far: 0.4 },
  cutoff: { near: 0.07, far: 0.5 },
  resonance: { near: 0.18, far: 0.7 },
  attack: { near: 0.12, far: 0.5 },
  decay: { near: 0.12, far: 0.5 },
  sustain: { near: 0.1, far: 0.5 },
  release: { near: 0.13, far: 0.5 },
  rate: { near: 0.05, far: 0.4 },
  depth: { near: 0.12, far: 0.6 },
}

/** Below this the LFO can't be heard, so its other settings don't matter. */
const STILL = 0.02
/** Above this a note hardly drops after its peak, so decay doesn't matter. */
const STEADY = 0.95
/** Times shorter than these all sound instant. */
const INSTANT = { attack: 0.02, release: 0.05 }

/** The settings as they're heard, so different settings with the same effect compare as equal. */
function heard(patch: Patch): Patch {
  const { envelope, ...rest } = audible(patch)
  return {
    ...rest,
    filter: patch.bypass.filter ? { type: 'lowpass', cutoff: RANGES.cutoff.max, resonance: 0 } : patch.filter,
    envelope: {
      ...envelope,
      attack: Math.max(envelope.attack, INSTANT.attack),
      release: Math.max(envelope.release, INSTANT.release),
    },
  }
}

const BYPASSED = {
  filter: { topic: 'bypassFilter', advice: 'The filter is bypassed. Switch it back on.' },
  amplifier: { topic: 'bypassAmplifier', advice: 'The amplifier is bypassed. Switch it back on.' },
  lfo: { topic: 'bypassLfo', advice: 'The LFO is bypassed. Switch it back on.' },
} satisfies Record<string, Pick<Difference, 'topic' | 'advice'>>

/**
 * What you'd need to change to get from one sound to another, biggest difference first.
 * Challenges only use the simple synth, so the advanced settings aren't compared.
 */
export function differences(from: Patch, to: Patch): Difference[] {
  const mine = heard(from)
  const target = heard(to)
  const found: Difference[] = []

  const add = (stage: Stage, topic: Topic, size: number, advice: string) => {
    if (size <= 0) return
    const bypassed = stage in from.bypass && from.bypass[stage as keyof Patch['bypass']]
    found.push({ stage, topic, size, advice, ...(bypassed && BYPASSED[stage as keyof typeof BYPASSED]) })
  }
  const choice = (stage: Stage, topic: Topic, same: boolean, advice: string) => add(stage, topic, same ? 0 : 1, advice)
  const slider = (stage: Stage, topic: keyof typeof TOLERANCE, label: string, value: number, wanted: number) => {
    const range: Range = RANGES[topic]
    const { near, far } = TOLERANCE[topic]
    const gap = travelOf(range, value) - travelOf(range, wanted)
    add(stage, topic, Math.min(1, (Math.abs(gap) - near) / (far - near)), `${label} is too ${gap > 0 ? 'high' : 'low'}.`)
  }

  choice('oscillator', 'waveform', mine.oscillator.waveform === target.oscillator.waveform, 'Try a different waveform.')
  slider('oscillator', 'octave', 'Octave', mine.oscillator.octave, target.oscillator.octave)
  slider('oscillator', 'fineTune', 'Fine tune', mine.oscillator.fineTune, target.oscillator.fineTune)

  choice('filter', 'filterType', mine.filter.type === target.filter.type, 'Try a different filter type.')
  slider('filter', 'cutoff', 'Cutoff', mine.filter.cutoff, target.filter.cutoff)
  slider('filter', 'resonance', 'Resonance', mine.filter.resonance, target.filter.resonance)

  slider('amplifier', 'attack', 'Attack', mine.envelope.attack, target.envelope.attack)
  slider('amplifier', 'sustain', 'Sustain', mine.envelope.sustain, target.envelope.sustain)
  if (target.envelope.sustain < STEADY) slider('amplifier', 'decay', 'Decay', mine.envelope.decay, target.envelope.decay)
  slider('amplifier', 'release', 'Release', mine.envelope.release, target.envelope.release)

  slider('lfo', 'depth', 'Depth', mine.lfo.depth, target.lfo.depth)
  if (target.lfo.depth > STILL) {
    choice('lfo', 'lfoTarget', mine.lfo.target === target.lfo.target, 'Point the LFO at something else.')
    slider('lfo', 'rate', 'Rate', mine.lfo.rate, target.lfo.rate)
  }
  // Sorting keeps the order above for equal sizes, which is the order the sound travels.
  return found.sort((a, b) => b.size - a.size)
}

/** How alike two sounds are, from 0 to 100. It's only 100 once no difference is left to hear. */
export function likeness(from: Patch, to: Patch) {
  const found = differences(from, to)
  if (!found.length) return 100
  // Falls quickly at first and then levels off, so with many differences left, fixing one still shows.
  const total = found.reduce((sum, { size }) => sum + size, 0)
  return Math.min(99, Math.round(100 / (1 + total)))
}
