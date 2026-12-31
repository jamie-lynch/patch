import { describe, expect, it } from 'vitest'
import { fromHash, toHash } from './link'
import { DEFAULT_PATCH, merge } from './patch'
import { presetOf, PRESET_NAMES, PRESETS } from './presets'

describe('links', () => {
  it.each(PRESET_NAMES)('%s survives the round trip', (name) => {
    const patch = fromHash(`#${toHash(PRESETS[name])}`)!
    expect(patch).toEqual(PRESETS[name])
    expect(presetOf(patch)).toBe(name)
  })

  it('carries bypasses but not volume', () => {
    const patch = merge(DEFAULT_PATCH, { volume: 0.1, bypass: { filter: true, lfo: true } })
    expect(fromHash(toHash(patch))).toEqual({ ...patch, volume: DEFAULT_PATCH.volume })
  })

  it('carries the advanced settings only when they’re in use', () => {
    const patch = merge(DEFAULT_PATCH, { advanced: true, noise: 0.25, second: { waveform: 'square', octave: -1, fineTune: -7, level: 0.8 }, oscillator: { width: 0.2 }, filterEnvelope: { amount: -0.6, attack: 0.1, decay: 1, sustain: 0.4, release: 2 } })
    expect(fromHash(toHash(patch))).toEqual(patch)
    expect(toHash(merge(patch, { advanced: false }))).toBe(toHash(DEFAULT_PATCH))
  })

  // If this fails, links people have already shared would change sound. Add a version instead.
  it('still opens version 1 links', () => {
    const link = '#v=1&wave=square&octave=-1&tune=12&filter=bandpass&cutoff=523.3&resonance=7.5&attack=0.2&decay=0.4&sustain=0.35&release=1.5&lfo=volume&rate=6.5&depth=0.8&bypass=amplifier'
    expect(fromHash(link)).toEqual({
      oscillator: { waveform: 'square', octave: -1, fineTune: 12, width: 0.5 },
      filter: { type: 'bandpass', cutoff: 523.3, resonance: 7.5 },
      envelope: { attack: 0.2, decay: 0.4, sustain: 0.35, release: 1.5 },
      lfo: { target: 'volume', rate: 6.5, depth: 0.8 },
      volume: DEFAULT_PATCH.volume,
      bypass: { filter: false, amplifier: true, lfo: false },
      // Added since. Old links must leave these silent.
      advanced: false,
      noise: 0,
      second: DEFAULT_PATCH.second,
      filterEnvelope: { ...DEFAULT_PATCH.filterEnvelope, amount: 0 },
    })
    // The first advanced links had no pulse width or filter envelope.
    expect(fromHash(`${link}&wave2=sine&octave2=1&tune2=5&level2=0.5&noise=0.1`)).toMatchObject({
      advanced: true,
      noise: 0.1,
      second: { waveform: 'sine', octave: 1, fineTune: 5, level: 0.5 },
      oscillator: { width: 0.5 },
      filterEnvelope: { amount: 0 },
    })
  })

  it('ignores things that aren’t links', () => {
    for (const hash of ['', '#', '#hello', '#v=99&wave=sine']) expect(fromHash(hash)).toBeUndefined()
  })

  it('repairs damaged links', () => {
    const patch = fromHash('#v=1&wave=banana&octave=1.4&cutoff=999999&resonance=-5&attack=NaN&decay=&rate=Infinity&bypass=x')!
    expect(patch).toEqual(merge(DEFAULT_PATCH, { oscillator: { octave: 1 }, filter: { cutoff: 16000, resonance: 0 } }))
  })
})
