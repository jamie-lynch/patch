import type { Stage } from './guide'
import { DEFAULT_PATCH, merge, type Change, type Patch } from './patch'

export interface Challenge {
  title: string
  summary: string
  /** What to listen for, and how much has changed. */
  text: string
  /** Settings to change from START to get the mystery sound. */
  target: Change
  /** Seconds to hold the note, long enough to hear what matters. */
  hold: number
  /** The panel to show first on phones, where the text already says where to look. */
  stage?: Stage
  /** Shown once it's matched. */
  result: string
}

/** Every challenge starts from this plain, bright, steady sound. */
export const START = {
  oscillator: { waveform: 'sawtooth', octave: 0, fineTune: 0 },
  filter: { type: 'lowpass', cutoff: 5000, resonance: 0 },
  envelope: { attack: 0.01, decay: 0.3, sustain: 1, release: 0.2 },
  lfo: { rate: 3, depth: 0, target: 'pitch' },
  bypass: { filter: false, amplifier: false, lfo: false },
  advanced: false,
} satisfies Change

export const CHALLENGES = {
  wave: {
    title: 'Name that wave',
    summary: 'One control, in the oscillator.',
    text: 'Only the waveform is different. Listen to the character of the sound, not the pitch.',
    target: { oscillator: { waveform: 'square' } },
    hold: 1.2,
    stage: 'oscillator',
    result: 'It was a square wave. The missing harmonics give it that hollow sound.',
  },
  darker: {
    title: 'Lights down',
    summary: 'One control, in the filter.',
    text: 'It’s the same wave, but something has taken the brightness out of it.',
    target: { filter: { cutoff: 600 } },
    hold: 1.2,
    stage: 'filter',
    result: 'The cutoff was down at 600 Hz, so only the lowest few harmonics got through.',
  },
  flute: {
    title: 'Small and soft',
    summary: 'Two controls, both in the oscillator.',
    text: 'Two things have changed in the oscillator. Work out the pitch first, then the character.',
    target: { oscillator: { waveform: 'triangle', octave: 1 } },
    hold: 1.2,
    stage: 'oscillator',
    result: 'A triangle wave, one octave up. It has so few harmonics that it sounds close to a flute.',
  },
  swell: {
    title: 'In no hurry',
    summary: 'Two controls, both in the amplifier.',
    text: 'The tone is the same, but the note has a different shape. Listen to how it begins and how it ends.',
    target: { envelope: { attack: 0.6, release: 1.4 } },
    hold: 1.5,
    stage: 'amplifier',
    result: 'A slow attack and a long release. That’s most of what turns a plain sound into a pad.',
  },
  pluck: {
    title: 'Let it ring',
    summary: 'Three controls, in the filter and the amplifier.',
    text: 'This note won’t stay, however long the key is held. It’s a little darker too.',
    target: { filter: { cutoff: 1300 }, envelope: { decay: 1, sustain: 0 } },
    hold: 1.8,
    stage: 'amplifier',
    result: 'With sustain at zero, the decay time sets how long it rings. The lower cutoff makes it more like a string than a buzzer.',
  },
  pulse: {
    title: 'Something’s moving',
    summary: 'Three controls, all in the LFO.',
    text: 'The LFO is at work. Ask yourself what it’s moving, then how fast, then how far.',
    target: { lfo: { target: 'volume', rate: 7, depth: 0.7 } },
    hold: 1.8,
    stage: 'lfo',
    result: 'It was tremolo: the LFO turning the volume up and down seven times a second.',
  },
  wobble: {
    title: 'Low and restless',
    summary: 'Everywhere but the amplifier.',
    text: 'Now several panels at once. Start with the pitch, then the tone, and leave the movement until last.',
    target: {
      oscillator: { octave: -2 },
      filter: { cutoff: 500, resonance: 10 },
      lfo: { target: 'filter', rate: 1.5, depth: 0.6 },
    },
    hold: 2.2,
    result: 'A wobble bass. The LFO sweeps a resonant filter, which is why you hear the harmonics being picked out one by one.',
  },
  blind: {
    title: 'No clues',
    summary: 'It could be anything. This one’s only for good ears.',
    text: 'You’re on your own this time. Fix the most obvious difference, listen again, and repeat.',
    target: {
      oscillator: { waveform: 'square', octave: -1 },
      filter: { cutoff: 1200, resonance: 9 },
      envelope: { attack: 0.35, release: 1 },
      lfo: { rate: 5.5, depth: 0.35 },
    },
    hold: 2.2,
    result: 'A square wave an octave down, with a resonant filter, a gentle attack and some vibrato. You worked that out by ear, which is just how people learn to copy sounds from records.',
  },
} satisfies Record<string, Challenge>

export type ChallengeId = keyof typeof CHALLENGES
export const CHALLENGE_IDS = Object.keys(CHALLENGES) as ChallengeId[]

/** The two sounds of a challenge, at the volume you're listening at. */
export function soundsOf(challenge: Challenge, now: Patch) {
  const start = merge(merge(DEFAULT_PATCH, START), { volume: now.volume })
  return { start, target: merge(start, challenge.target) }
}
