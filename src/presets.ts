import { DEFAULT_PATCH, merge, type Change, type Patch } from './patch'

const CHANGES = {
  Classic: {},
  Bass: {
    oscillator: { waveform: 'square', octave: -2 },
    filter: { cutoff: 500, resonance: 6 },
    envelope: { attack: 0.005, decay: 0.25, sustain: 0.6, release: 0.12 },
  },
  Pad: {
    filter: { cutoff: 1100, resonance: 2 },
    envelope: { attack: 0.8, decay: 0.8, sustain: 0.85, release: 1.6 },
    lfo: { rate: 0.4, depth: 0.3, target: 'filter' },
  },
  Pluck: {
    filter: { cutoff: 2600, resonance: 5 },
    envelope: { attack: 0.005, decay: 0.7, sustain: 0, release: 0.5 },
  },
  Organ: {
    oscillator: { waveform: 'triangle' },
    filter: { cutoff: 8000, resonance: 0 },
    envelope: { attack: 0.01, decay: 0.05, sustain: 1, release: 0.06 },
    lfo: { rate: 6.5, depth: 0.35, target: 'volume' },
  },
  Wobble: {
    oscillator: { octave: -2 },
    filter: { cutoff: 500, resonance: 12 },
    envelope: { attack: 0.01, sustain: 0.9, release: 0.2 },
    lfo: { rate: 3, depth: 0.7, target: 'filter' },
  },
} satisfies Record<string, Change>

/** These use the advanced controls, one or two each, so they're only offered with those on show. */
const ADVANCED = {
  Brass: {
    advanced: true,
    second: { waveform: 'sawtooth', octave: 0, fineTune: 6, level: 0.6 },
    filter: { cutoff: 500, resonance: 2 },
    filterEnvelope: { amount: 0.6, attack: 0.09, decay: 0.5, sustain: 0.55, release: 0.2 },
    envelope: { attack: 0.03, decay: 0.2, sustain: 0.9, release: 0.15 },
  },
  Lead: {
    advanced: true,
    second: { waveform: 'sawtooth', octave: 0, fineTune: 14, level: 0.9 },
    filter: { cutoff: 4500, resonance: 3 },
    envelope: { attack: 0.01, decay: 0.3, sustain: 0.85, release: 0.25 },
    lfo: { rate: 5.5, depth: 0.12, target: 'pitch' },
  },
  Clav: {
    advanced: true,
    oscillator: { waveform: 'square', width: 0.15 },
    filter: { cutoff: 900, resonance: 6 },
    filterEnvelope: { amount: 0.5, attack: 0.005, decay: 0.25, sustain: 0, release: 0.1 },
    envelope: { attack: 0.005, decay: 0.8, sustain: 0.1, release: 0.08 },
  },
  Wind: {
    advanced: true,
    noise: 1,
    filter: { cutoff: 1200, resonance: 14 },
    envelope: { attack: 0.9, decay: 0.5, sustain: 1, release: 1.6 },
    lfo: { rate: 0.25, depth: 0.4, target: 'filter' },
  },
} satisfies Record<string, Change>

export type PresetName = keyof typeof CHANGES | keyof typeof ADVANCED
export const SIMPLE_PRESETS = Object.keys(CHANGES) as PresetName[]
export const PRESET_NAMES = [...SIMPLE_PRESETS, ...(Object.keys(ADVANCED) as PresetName[])]
export const PRESETS = Object.fromEntries(
  Object.entries({ ...CHANGES, ...ADVANCED }).map(([name, change]) => [name, merge(DEFAULT_PATCH, change)]),
) as Record<PresetName, Patch>

/** The preset these settings came from, until something you can hear changes, other than volume or a bypass. */
export const presetOf = (patch: Patch) =>
  (patch.advanced ? PRESET_NAMES : SIMPLE_PRESETS).find((name) => {
    const { bypass, volume, advanced, second, noise, filterEnvelope, oscillator } = patch
    return JSON.stringify(merge(PRESETS[name], { bypass, volume, advanced, ...(!advanced && { second, noise, filterEnvelope, oscillator: { width: oscillator.width } }) })) === JSON.stringify(patch)
  })
