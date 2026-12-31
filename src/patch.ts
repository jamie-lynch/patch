/** Every setting of the synth. The UI edits a Patch and the audio engine plays it. */
export interface Patch {
  oscillator: {
    waveform: Waveform
    /** Whole octaves up or down from the key played. */
    octave: number
    /** Cents: hundredths of a semitone. */
    fineTune: number
  }
  filter: {
    type: FilterType
    /** Hz */
    cutoff: number
    /** Boost at the cutoff, in decibels. */
    resonance: number
  }
  /** Times in seconds. Sustain is a level from 0 to 1. */
  envelope: { attack: number; decay: number; sustain: number; release: number }
  lfo: {
    /** Hz */
    rate: number
    /** 0 (no effect) to 1. */
    depth: number
    target: LfoTarget
  }
  /** 0 to 1, as shown on the slider. */
  volume: number
}

export const WAVEFORMS = ['sine', 'triangle', 'sawtooth', 'square'] as const
export type Waveform = (typeof WAVEFORMS)[number]

export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass'] as const
export type FilterType = (typeof FILTER_TYPES)[number]

export const LFO_TARGETS = ['pitch', 'filter', 'volume'] as const
export type LfoTarget = (typeof LFO_TARGETS)[number]

export const DEFAULT_PATCH: Patch = {
  oscillator: { waveform: 'sawtooth', octave: 0, fineTune: 0 },
  filter: { type: 'lowpass', cutoff: 2000, resonance: 4 },
  envelope: { attack: 0.01, decay: 0.3, sustain: 0.7, release: 0.3 },
  lfo: { rate: 5, depth: 0, target: 'pitch' },
  volume: 0.6,
}
