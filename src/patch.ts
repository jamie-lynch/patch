/** Every setting of the synth. The UI edits a Patch and the audio engine plays it. */
export interface Patch {
  oscillator: {
    waveform: Waveform
    /** Whole octaves up or down from the key played. */
    octave: number
    /** Cents: hundredths of a semitone. */
    fineTune: number
    /** Advanced only. How much of each cycle a square wave spends up: 0.5 is an even square. */
    width: number
  }
  /** Advanced only. A second oscillator, mixed with the first before the filter. */
  second: {
    waveform: Waveform
    octave: number
    /** Cents. A little away from the first oscillator is what thickens the sound. */
    fineTune: number
    /** 0 (silent) to 1 (as loud as the first). */
    level: number
  }
  /** Advanced only. How much of the sound is noise, from 0 to 1, where nothing else is left. */
  noise: number
  filter: {
    type: FilterType
    /** Hz */
    cutoff: number
    /** Boost at the cutoff, in decibels. */
    resonance: number
  }
  /**
   * Advanced only. Moves the cutoff over the life of each note. The amount is how far and
   * which way, from -1 to 1, and the rest work like the amplifier's envelope.
   */
  filterEnvelope: { amount: number; attack: number; decay: number; sustain: number; release: number }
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
  /** Whether the advanced controls are shown. They're only heard while they are. */
  advanced: boolean
}

export const WAVEFORMS = ['sine', 'triangle', 'sawtooth', 'square'] as const
export type Waveform = (typeof WAVEFORMS)[number]

export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass'] as const
export type FilterType = (typeof FILTER_TYPES)[number]

export const LFO_TARGETS = ['pitch', 'filter', 'volume'] as const
export type LfoTarget = (typeof LFO_TARGETS)[number]

export const DEFAULT_PATCH: Patch = {
  oscillator: { waveform: 'sawtooth', octave: 0, fineTune: 0, width: 0.5 },
  second: { waveform: 'sawtooth', octave: 0, fineTune: 10, level: 0 },
  noise: 0,
  filter: { type: 'lowpass', cutoff: 2000, resonance: 4 },
  // Ready to pluck as soon as the amount is turned up.
  filterEnvelope: { amount: 0, attack: 0.005, decay: 0.4, sustain: 0, release: 0.3 },
  envelope: { attack: 0.01, decay: 0.3, sustain: 0.7, release: 0.3 },
  lfo: { rate: 5, depth: 0, target: 'pitch' },
  volume: 0.6,
  bypass: { filter: false, amplifier: false, lfo: false },
  advanced: false,
}

/** Some settings to change, leaving the rest alone. */
export type Change = {
  [Section in keyof Patch]?: Patch[Section] extends object ? Partial<Patch[Section]> : Patch[Section]
}

export const merge = (patch: Patch, change: Change): Patch => ({
  oscillator: { ...patch.oscillator, ...change.oscillator },
  second: { ...patch.second, ...change.second },
  noise: change.noise ?? patch.noise,
  filter: { ...patch.filter, ...change.filter },
  filterEnvelope: { ...patch.filterEnvelope, ...change.filterEnvelope },
  envelope: { ...patch.envelope, ...change.envelope },
  lfo: { ...patch.lfo, ...change.lfo },
  volume: change.volume ?? patch.volume,
  bypass: { ...patch.bypass, ...change.bypass },
  advanced: change.advanced ?? patch.advanced,
})

/** With the amplifier bypassed a note is just on or off, but fast enough fades avoid a click. */
const ON_OFF = { attack: 0.005, decay: 0.02, sustain: 1, release: 0.02 }

/** The settings that take effect once the amplifier and LFO bypasses and the Advanced switch are applied. */
export const audible = (patch: Patch): Patch => ({
  ...patch,
  envelope: patch.bypass.amplifier ? ON_OFF : patch.envelope,
  lfo: patch.bypass.lfo ? { ...patch.lfo, depth: 0 } : patch.lfo,
  oscillator: patch.advanced ? patch.oscillator : { ...patch.oscillator, width: 0.5 },
  filterEnvelope: patch.advanced ? patch.filterEnvelope : { ...patch.filterEnvelope, amount: 0 },
  second: patch.advanced ? patch.second : { ...patch.second, level: 0 },
  noise: patch.advanced ? patch.noise : 0,
})

/** How strongly each source goes into the filter. The total stays about as loud, however they're mixed. */
export function mixOf(patch: Patch) {
  const { second, noise } = audible(patch)
  // Loudness is heard roughly on a curve, so squaring makes the slider feel even.
  const level = second.level ** 2
  const tone = Math.cos((noise * Math.PI) / 2) / Math.hypot(1, level)
  return { first: tone, second: tone * level, noise: Math.sin((noise * Math.PI) / 2) }
}
