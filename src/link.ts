import { DEFAULT_PATCH, FILTER_TYPES, LFO_TARGETS, merge, WAVEFORMS, type Patch } from './patch'
import { RANGES, type Range } from './range'

/**
 * Turns a patch into the part of a link after the #, and back. For example:
 *   v=1&wave=sawtooth&octave=0&tune=0&filter=lowpass&cutoff=2000...
 * It holds every setting, not just the changed ones, so a link keeps its sound even if the
 * default patch changes. The advanced settings are only there if the sound uses them. People keep links, so never change what a name means: add a new
 * version instead. Volume is left out, because it belongs to whoever is listening.
 */
const VERSION = '1'
const STAGES = ['filter', 'amplifier', 'lfo'] as const

const short = (value: number) => String(Number(value.toPrecision(4)))

export function toHash({ oscillator, filter, envelope, lfo, bypass, advanced, second, noise, filterEnvelope }: Patch) {
  const bypassed = STAGES.filter((stage) => bypass[stage])
  return new URLSearchParams({
    v: VERSION,
    wave: oscillator.waveform,
    octave: short(oscillator.octave),
    tune: short(oscillator.fineTune),
    filter: filter.type,
    cutoff: short(filter.cutoff),
    resonance: short(filter.resonance),
    attack: short(envelope.attack),
    decay: short(envelope.decay),
    sustain: short(envelope.sustain),
    release: short(envelope.release),
    lfo: lfo.target,
    rate: short(lfo.rate),
    depth: short(lfo.depth),
    ...(advanced && {
      wave2: second.waveform,
      octave2: short(second.octave),
      tune2: short(second.fineTune),
      level2: short(second.level),
      noise: short(noise),
      width: short(oscillator.width),
      amount: short(filterEnvelope.amount),
      attack2: short(filterEnvelope.attack),
      decay2: short(filterEnvelope.decay),
      sustain2: short(filterEnvelope.sustain),
      release2: short(filterEnvelope.release),
    }),
    ...(bypassed.length && { bypass: bypassed.join('.') }),
  }).toString()
}

/** Links can be cut short or edited, so anything unusable falls back to its default. */
export function fromHash(hash: string): Patch | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('v') !== VERSION) return undefined

  const number = (name: string, { min, max }: Range, fallback: number) => {
    const text = params.get(name)
    const value = Number(text)
    return text && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
  }
  const choice = <T extends string>(name: string, options: readonly T[], fallback: T) =>
    options.find((option) => option === params.get(name)) ?? fallback

  const { oscillator, second, filter, filterEnvelope, envelope, lfo } = DEFAULT_PATCH
  const bypassed = params.get('bypass')?.split('.') ?? []
  return merge(DEFAULT_PATCH, {
    oscillator: {
      waveform: choice('wave', WAVEFORMS, oscillator.waveform),
      octave: Math.round(number('octave', RANGES.octave, oscillator.octave)),
      fineTune: number('tune', RANGES.fineTune, oscillator.fineTune),
      width: number('width', RANGES.width, oscillator.width),
    },
    second: {
      waveform: choice('wave2', WAVEFORMS, second.waveform),
      octave: Math.round(number('octave2', RANGES.octave, second.octave)),
      fineTune: number('tune2', RANGES.fineTune, second.fineTune),
      level: number('level2', RANGES.level, second.level),
    },
    noise: number('noise', RANGES.noise, DEFAULT_PATCH.noise),
    advanced: params.has('level2') || params.has('noise'),
    filter: {
      type: choice('filter', FILTER_TYPES, filter.type),
      cutoff: number('cutoff', RANGES.cutoff, filter.cutoff),
      resonance: number('resonance', RANGES.resonance, filter.resonance),
    },
    filterEnvelope: {
      amount: number('amount', RANGES.amount, filterEnvelope.amount),
      attack: number('attack2', RANGES.attack, filterEnvelope.attack),
      decay: number('decay2', RANGES.decay, filterEnvelope.decay),
      sustain: number('sustain2', RANGES.sustain, filterEnvelope.sustain),
      release: number('release2', RANGES.release, filterEnvelope.release),
    },
    envelope: {
      attack: number('attack', RANGES.attack, envelope.attack),
      decay: number('decay', RANGES.decay, envelope.decay),
      sustain: number('sustain', RANGES.sustain, envelope.sustain),
      release: number('release', RANGES.release, envelope.release),
    },
    lfo: {
      target: choice('lfo', LFO_TARGETS, lfo.target),
      rate: number('rate', RANGES.rate, lfo.rate),
      depth: number('depth', RANGES.depth, lfo.depth),
    },
    bypass: Object.fromEntries(STAGES.map((stage) => [stage, bypassed.includes(stage)])),
  })
}

export const linkTo = (patch: Patch) => `${location.origin}${location.pathname}#${toHash(patch)}`
