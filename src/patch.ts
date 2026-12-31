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
  /** Stages switched out of the signal path. */
  bypass: { filter: boolean; amplifier: boolean; lfo: boolean }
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
  bypass: { filter: false, amplifier: false, lfo: false },
}

/** Some settings to change, leaving the rest alone. */
export type Change = {
  [Section in keyof Patch]?: Patch[Section] extends object ? Partial<Patch[Section]> : Patch[Section]
}

export const merge = (patch: Patch, change: Change): Patch => ({
  oscillator: { ...patch.oscillator, ...change.oscillator },
  filter: { ...patch.filter, ...change.filter },
  envelope: { ...patch.envelope, ...change.envelope },
  lfo: { ...patch.lfo, ...change.lfo },
  volume: change.volume ?? patch.volume,
  bypass: { ...patch.bypass, ...change.bypass },
})

/** With the amplifier bypassed a note is just on or off, but fast enough fades avoid a click. */
const ON_OFF = { attack: 0.005, decay: 0.02, sustain: 1, release: 0.02 }

/** The settings that take effect once the amplifier and LFO bypasses are applied. */
export const audible = (patch: Patch): Patch => ({
  ...patch,
  envelope: patch.bypass.amplifier ? ON_OFF : patch.envelope,
  lfo: patch.bypass.lfo ? { ...patch.lfo, depth: 0 } : patch.lfo,
})
