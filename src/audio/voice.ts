import type { EnvelopeProgress } from '../envelope'
import { audible, mixOf, type Patch } from '../patch'
import { pulseHarmonic } from '../pulse'
import { EnvelopeCurve } from './curve'

/** Peak level of one note. Quiet enough that a chord doesn't overload the output. */
export const PEAK = 0.2

/** Settings that jump would crackle, so they glide over about this many seconds. */
export const SMOOTHING = 0.01

/** The LFO's connections into each note. Both are in cents. */
export interface Modulation {
  pitch: AudioNode
  filter: AudioNode
}

export interface VoiceOptions {
  patch: Patch
  frequency: number
  time: number
  output: AudioNode
  modulation: Modulation
}

const detune = ({ octave, fineTune }: Pick<Patch['oscillator'], 'octave' | 'fineTune'>) => octave * 1200 + fineTune

/** Web Audio reads Q as decibels for low and high-pass, but as a ratio for band-pass. */
const filterQ = ({ type, resonance }: Patch['filter']) => (type === 'bandpass' ? 10 ** (resonance / 20) : resonance)

const NOISE_SECONDS = 2
const noises = new WeakMap<BaseAudioContext, AudioBuffer>()

/** White noise: every sample is random, so every frequency is equally strong. All notes share one recording. */
function noiseFor(ctx: BaseAudioContext) {
  let buffer = noises.get(ctx)
  if (!buffer) {
    buffer = new AudioBuffer({ length: NOISE_SECONDS * ctx.sampleRate, sampleRate: ctx.sampleRate })
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    noises.set(ctx, buffer)
  }
  return buffer
}

/** How far the filter envelope moves the cutoff at 100%, in cents. That's four octaves. */
export const ENVELOPE_SWEEP = 4800

const PULSE_HARMONICS = 1024
/** Web browsers scale their own square wave so its ripples stay within 1. This matches that. */
const PULSE_LEVEL = 0.848
const pulses = new WeakMap<BaseAudioContext, { width: number; wave: PeriodicWave }>()

/** Browsers have no pulse wave, so this adds one up from sine waves. Only the latest is kept, for all notes to share. */
function pulseFor(ctx: BaseAudioContext, width: number) {
  const latest = pulses.get(ctx)
  if (latest?.width === width) return latest.wave
  const real = new Float32Array(PULSE_HARMONICS)
  const imag = new Float32Array(PULSE_HARMONICS)
  for (let n = 1; n < PULSE_HARMONICS; n++) {
    const { sin, cos } = pulseHarmonic(n, width)
    imag[n] = PULSE_LEVEL * sin
    real[n] = PULSE_LEVEL * cos
  }
  const wave = new PeriodicWave(ctx, { real, imag, disableNormalization: true })
  pulses.set(ctx, { width, wave })
  return wave
}

/** One sounding note: oscillators and noise, then filter, then amplifier. */
export class Voice {
  readonly #ctx: BaseAudioContext
  readonly #frequency: number
  readonly #modulation: Modulation
  readonly #oscillator: OscillatorNode
  readonly #first: GainNode
  /** Where the sources meet, on their way to the filter. */
  readonly #mix: GainNode
  /** These two are only made once they're turned up, so a simple sound stays light on a phone. */
  #second: { source: OscillatorNode; gain: GainNode } | undefined
  #noise: { source: AudioBufferSourceNode; gain: GainNode } | undefined
  readonly #filter: BiquadFilterNode
  /** The filtered and unfiltered sound. Bypassing fades between them. */
  readonly #wet: GainNode
  readonly #dry: GainNode
  readonly #amp: GainNode
  readonly #start: number
  readonly #envelope: EnvelopeCurve
  /** Only made while the advanced controls are on. The gain sets how far it moves the cutoff. */
  #sweep: { source: ConstantSourceNode; curve: EnvelopeCurve; gain: GainNode } | undefined
  /** The pulse width in use, or undefined for one of the browser's own waves. */
  #width: number | undefined

  constructor(ctx: BaseAudioContext, { patch, frequency, time, output, modulation }: VoiceOptions) {
    const { oscillator, filter, envelope, bypass } = audible(patch)
    this.#ctx = ctx
    this.#frequency = frequency
    this.#modulation = modulation
    this.#start = time

    this.#oscillator = new OscillatorNode(ctx, { frequency, detune: detune(oscillator) })
    this.#setWave(oscillator)
    this.#filter = new BiquadFilterNode(ctx, { type: filter.type, frequency: filter.cutoff, Q: filterQ(filter) })
    this.#amp = new GainNode(ctx, { gain: 0 })
    this.#wet = new GainNode(ctx, { gain: bypass.filter ? 0 : 1 })
    this.#dry = new GainNode(ctx, { gain: bypass.filter ? 1 : 0 })
    this.#first = new GainNode(ctx, { gain: mixOf(patch).first })
    this.#mix = new GainNode(ctx)
    this.#oscillator.connect(this.#first).connect(this.#mix)
    this.#addSources(patch, time)
    this.#addSweep(patch, time)
    this.#mix.connect(this.#filter).connect(this.#wet).connect(this.#amp)
    this.#mix.connect(this.#dry).connect(this.#amp)
    this.#amp.connect(output)
    modulation.pitch.connect(this.#oscillator.detune)
    modulation.filter.connect(this.#filter.detune)

    this.#envelope = new EnvelopeCurve(this.#amp.gain, { settings: envelope, time, peak: PEAK })
    this.#oscillator.start(time)

    this.#oscillator.addEventListener('ended', () => {
      // The LFO outlives the note, so it would otherwise keep every old note in memory.
      modulation.pitch.disconnect(this.#oscillator.detune)
      if (this.#second) modulation.pitch.disconnect(this.#second.source.detune)
      modulation.filter.disconnect(this.#filter.detune)
      this.#amp.disconnect()
    })
  }

  onEnded(callback: () => void) {
    this.#oscillator.addEventListener('ended', callback)
  }

  /** Applies changed settings to a held note. The attack it started with stays. */
  update(patch: Patch, time: number) {
    const { oscillator, filter, filterEnvelope, envelope, bypass } = audible(patch)
    this.#wet.gain.setTargetAtTime(bypass.filter ? 0 : 1, time, SMOOTHING)
    this.#dry.gain.setTargetAtTime(bypass.filter ? 1 : 0, time, SMOOTHING)
    this.#setWave(oscillator)
    this.#oscillator.detune.setTargetAtTime(detune(oscillator), time, SMOOTHING)
    const mix = mixOf(patch)
    this.#first.gain.setTargetAtTime(mix.first, time, SMOOTHING)
    if (this.#second) {
      this.#second.source.type = patch.second.waveform
      this.#second.source.detune.setTargetAtTime(detune(patch.second), time, SMOOTHING)
      this.#second.gain.gain.setTargetAtTime(mix.second, time, SMOOTHING)
    }
    this.#noise?.gain.gain.setTargetAtTime(mix.noise, time, SMOOTHING)
    this.#addSources(patch, time)
    this.#filter.type = filter.type
    this.#filter.frequency.setTargetAtTime(filter.cutoff, time, SMOOTHING)
    this.#filter.Q.setTargetAtTime(filterQ(filter), time, SMOOTHING)
    this.#sweep?.gain.gain.setTargetAtTime(filterEnvelope.amount * ENVELOPE_SWEEP, time, SMOOTHING)
    this.#sweep?.curve.update(filterEnvelope, time)
    this.#addSweep(patch, time)
    this.#envelope.update(envelope, time)
  }

  /** Lets the note fade, over its own release time or a given one. */
  release(time: number, fade?: number) {
    const seconds = this.#envelope.release(time, fade)
    this.#sweep?.curve.release(time)
    // By twice the release time the curve is far too quiet for the cut to click.
    const end = time + seconds * 2
    for (const source of [this.#oscillator, this.#second?.source, this.#noise?.source, this.#sweep?.source]) source?.stop(end)
  }

  /** Seconds since the note began. */
  elapsed(time: number) {
    return Math.max(0, time - this.#start)
  }

  progress(time: number): EnvelopeProgress {
    return this.#envelope.progress(time)
  }

  filterProgress(time: number): EnvelopeProgress | undefined {
    return this.#sweep?.curve.progress(time)
  }

  #setWave({ waveform, width }: Patch['oscillator']) {
    const pulse = waveform === 'square' && width !== 0.5 ? width : undefined
    if (pulse === undefined) this.#oscillator.type = waveform
    // Changing wave has a cost, so not for every other setting that moves.
    else if (pulse !== this.#width) this.#oscillator.setPeriodicWave(pulseFor(this.#ctx, pulse))
    this.#width = pulse
  }

  #addSweep(patch: Patch, time: number) {
    if (this.#sweep || !patch.advanced) return
    const late = time > this.#start
    const cents = patch.filterEnvelope.amount * ENVELOPE_SWEEP
    const source = new ConstantSourceNode(this.#ctx, { offset: 0 })
    const gain = new GainNode(this.#ctx, { gain: late ? 0 : cents })
    if (late) gain.gain.setTargetAtTime(cents, time, SMOOTHING)
    source.connect(gain).connect(this.#filter.detune)
    source.start(time)
    this.#sweep = { source, gain, curve: new EnvelopeCurve(source.offset, { settings: patch.filterEnvelope, time, settled: late }) }
  }

  /** Starts the second oscillator and the noise if they're wanted and not already running. */
  #addSources(patch: Patch, time: number) {
    const ctx = this.#ctx
    const mix = mixOf(patch)
    // At the start of a note the envelope already fades in. Later on, a sudden extra source would click.
    const fadeIn = (to: number) => {
      const gain = new GainNode(ctx, { gain: time > this.#start ? 0 : to })
      if (time > this.#start) gain.gain.setTargetAtTime(to, time, SMOOTHING)
      gain.connect(this.#mix)
      return gain
    }
    if (!this.#second && mix.second > 0) {
      const source = new OscillatorNode(ctx, { type: patch.second.waveform, frequency: this.#frequency, detune: detune(patch.second) })
      this.#modulation.pitch.connect(source.detune)
      const gain = fadeIn(mix.second)
      source.connect(gain)
      source.start(time)
      this.#second = { source, gain }
    }
    if (!this.#noise && mix.noise > 0) {
      const buffer = noiseFor(ctx)
      const source = new AudioBufferSourceNode(ctx, { buffer, loop: true })
      const gain = fadeIn(mix.noise)
      source.connect(gain)
      // Each note starts somewhere else in the recording, or a chord would play the same noise twice.
      // It has to be exactly on a sample: Safari blends the two either side, which dulls the noise.
      source.start(time, Math.floor(Math.random() * buffer.length) / buffer.sampleRate)
      this.#noise = { source, gain }
    }
  }
}
