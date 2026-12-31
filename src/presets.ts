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

export type PresetName = keyof typeof CHANGES
export const PRESET_NAMES = Object.keys(CHANGES) as PresetName[]
export const PRESETS = Object.fromEntries(
  PRESET_NAMES.map((name) => [name, merge(DEFAULT_PATCH, CHANGES[name])]),
) as Record<PresetName, Patch>

/** The preset these settings came from, until something you can hear changes, other than volume or a bypass. */
export const presetOf = (patch: Patch) =>
  PRESET_NAMES.find((name) => {
    const { bypass, volume, advanced, second, noise, filterEnvelope, oscillator } = patch
    return JSON.stringify(merge(PRESETS[name], { bypass, volume, advanced, ...(!advanced && { second, noise, filterEnvelope, oscillator: { width: oscillator.width } }) })) === JSON.stringify(patch)
  })
