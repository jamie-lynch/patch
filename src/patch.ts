/** Every setting of the synth. The UI edits a Patch and the audio engine plays it. */
export interface Patch {
  waveform: Waveform
  /** 0 to 1, as shown on the slider. */
  volume: number
}

export const WAVEFORMS = ['sine', 'triangle', 'sawtooth', 'square'] as const
export type Waveform = (typeof WAVEFORMS)[number]

export const DEFAULT_PATCH: Patch = { waveform: 'sawtooth', volume: 0.6 }
