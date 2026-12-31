import { curveLevel, timeConstant, type EnvelopeProgress } from '../envelope'
import { audible, mixOf, type Patch } from '../patch'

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
  readonly #attack: number
  #envelope: Patch['envelope']
  /** What the envelope does once the attack ends: curve `from` one level `to` another. */
  #curve: { at: number; from: number; to: number; seconds: number }
  #released = false

  constructor(ctx: BaseAudioContext, { patch, frequency, time, output, modulation }: VoiceOptions) {
    const { oscillator, filter, envelope, bypass } = audible(patch)
    this.#ctx = ctx
    this.#frequency = frequency
    this.#modulation = modulation
    this.#start = time
    this.#attack = envelope.attack
    this.#envelope = envelope

    this.#oscillator = new OscillatorNode(ctx, { type: oscillator.waveform, frequency, detune: detune(oscillator) })
    this.#filter = new BiquadFilterNode(ctx, { type: filter.type, frequency: filter.cutoff, Q: filterQ(filter) })
    this.#amp = new GainNode(ctx, { gain: 0 })
    this.#wet = new GainNode(ctx, { gain: bypass.filter ? 0 : 1 })
    this.#dry = new GainNode(ctx, { gain: bypass.filter ? 1 : 0 })
    this.#first = new GainNode(ctx, { gain: mixOf(patch).first })
    this.#mix = new GainNode(ctx)
    this.#oscillator.connect(this.#first).connect(this.#mix)
    this.#addSources(patch, time)
    this.#mix.connect(this.#filter).connect(this.#wet).connect(this.#amp)
    this.#mix.connect(this.#dry).connect(this.#amp)
    this.#amp.connect(output)
    modulation.pitch.connect(this.#oscillator.detune)
    modulation.filter.connect(this.#filter.detune)

    const attackEnd = time + envelope.attack
    this.#curve = { at: attackEnd, from: 1, to: envelope.sustain, seconds: envelope.decay }
    this.#amp.gain.setValueAtTime(0, time)
    this.#amp.gain.linearRampToValueAtTime(PEAK, attackEnd)
    this.#amp.gain.setTargetAtTime(PEAK * envelope.sustain, attackEnd, timeConstant(envelope.decay))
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
    const { oscillator, filter, envelope, bypass } = audible(patch)
    this.#wet.gain.setTargetAtTime(bypass.filter ? 0 : 1, time, SMOOTHING)
    this.#dry.gain.setTargetAtTime(bypass.filter ? 1 : 0, time, SMOOTHING)
    this.#oscillator.type = oscillator.waveform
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
    if (envelope.sustain !== this.#envelope.sustain || envelope.decay !== this.#envelope.decay) {
      this.#curveTo(envelope.sustain, envelope.decay, Math.max(time, this.#curve.at))
    }
    this.#envelope = envelope
  }

  release(time: number, seconds = this.#envelope.release) {
    this.#released = true
    this.#curveTo(0, seconds, time)
    // By twice the release time the curve is far too quiet for the cut to click.
    for (const source of [this.#oscillator, this.#second?.source, this.#noise?.source]) source?.stop(time + seconds * 2)
  }

  /** Seconds since the note began. */
  elapsed(time: number) {
    return Math.max(0, time - this.#start)
  }

  progress(time: number): EnvelopeProgress {
    const { at, seconds } = this.#curve
    const level = this.#levelAt(time)
    if (time < at) return { stage: 'attack', through: level, level }
    return { stage: this.#released ? 'release' : 'decay', through: Math.min(1, (time - at) / seconds), level }
  }

  /** The envelope's level, 0 to 1. Worked out here because browsers can't report it reliably. */
  #levelAt(time: number) {
    const { at, from, to, seconds } = this.#curve
    if (time < at) return Math.min(1, Math.max(0, time - this.#start) / this.#attack)
    return curveLevel(from, to, time - at, seconds)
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

  #curveTo(to: number, seconds: number, at: number) {
    const from = this.#levelAt(at)
    const { gain } = this.#amp
    gain.cancelScheduledValues(at)
    // Cancelling also removes an attack still in progress, so draw it again up to here.
    if (at <= this.#curve.at) gain.linearRampToValueAtTime(PEAK * from, at)
    else gain.setValueAtTime(PEAK * from, at)
    this.#curve = { at, from, to, seconds }
    gain.setTargetAtTime(PEAK * to, at, timeConstant(seconds))
  }
}
