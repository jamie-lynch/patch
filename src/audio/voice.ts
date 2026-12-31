import { curveLevel, timeConstant, type EnvelopeProgress } from '../envelope'
import { audible, type Patch } from '../patch'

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

const detune = ({ octave, fineTune }: Patch['oscillator']) => octave * 1200 + fineTune

/** Web Audio reads Q as decibels for low and high-pass, but as a ratio for band-pass. */
const filterQ = ({ type, resonance }: Patch['filter']) => (type === 'bandpass' ? 10 ** (resonance / 20) : resonance)

/** One sounding note: oscillator, then filter, then amplifier. */
export class Voice {
  readonly #oscillator: OscillatorNode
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
    this.#start = time
    this.#attack = envelope.attack
    this.#envelope = envelope

    this.#oscillator = new OscillatorNode(ctx, { type: oscillator.waveform, frequency, detune: detune(oscillator) })
    this.#filter = new BiquadFilterNode(ctx, { type: filter.type, frequency: filter.cutoff, Q: filterQ(filter) })
    this.#amp = new GainNode(ctx, { gain: 0 })
    this.#wet = new GainNode(ctx, { gain: bypass.filter ? 0 : 1 })
    this.#dry = new GainNode(ctx, { gain: bypass.filter ? 1 : 0 })
    this.#oscillator.connect(this.#filter).connect(this.#wet).connect(this.#amp)
    this.#oscillator.connect(this.#dry).connect(this.#amp)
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
    this.#oscillator.stop(time + seconds * 2)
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
