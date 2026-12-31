import { midiToFrequency } from '../notes'
import { audible, type Patch } from '../patch'
import { SMOOTHING, Voice, type Modulation } from './voice'

/** How far the LFO swings each target at full depth, in cents. */
export const VIBRATO = 100
export const FILTER_SWEEP = 2400

/** Loudness is heard roughly on a curve, so squaring makes the slider feel even. */
const volumeToGain = (volume: number) => volume ** 2

/**
 * The parts all notes share: one LFO, tremolo and volume. Takes any audio context,
 * so tests can render the whole sound offline.
 */
export class Synth {
  readonly #ctx: BaseAudioContext
  #patch: Patch
  readonly #lfo: OscillatorNode
  readonly #modulation: Modulation & { pitch: GainNode; filter: GainNode; volume: GainNode }
  readonly #tremolo: GainNode
  readonly #volume: GainNode

  constructor(ctx: BaseAudioContext, output: AudioNode, patch: Patch) {
    this.#ctx = ctx
    this.#patch = patch
    this.#lfo = new OscillatorNode(ctx, { type: 'sine', frequency: patch.lfo.rate })
    const amounts = this.#lfoAmounts(patch)
    this.#modulation = {
      pitch: new GainNode(ctx, { gain: amounts.pitch }),
      filter: new GainNode(ctx, { gain: amounts.filter }),
      volume: new GainNode(ctx, { gain: amounts.volume }),
    }
    this.#tremolo = new GainNode(ctx, { gain: 1 - amounts.volume })
    this.#volume = new GainNode(ctx, { gain: volumeToGain(patch.volume) })
    for (const amount of Object.values(this.#modulation)) this.#lfo.connect(amount)
    this.#modulation.volume.connect(this.#tremolo.gain)
    this.#tremolo.connect(this.#volume).connect(output)
    this.#lfo.start()
  }

  /** Lets the screens watch the LFO move. */
  watchLfo(watcher: AnalyserNode) {
    this.#lfo.connect(watcher)
  }

  play(note: number, time: number) {
    return new Voice(this.#ctx, {
      patch: this.#patch,
      frequency: midiToFrequency(note),
      time,
      output: this.#tremolo,
      modulation: this.#modulation,
    })
  }

  update(patch: Patch, time: number) {
    this.#patch = patch
    const amounts = this.#lfoAmounts(patch)
    const glide = (param: AudioParam, value: number) => param.setTargetAtTime(value, time, SMOOTHING)
    glide(this.#lfo.frequency, patch.lfo.rate)
    glide(this.#modulation.pitch.gain, amounts.pitch)
    glide(this.#modulation.filter.gain, amounts.filter)
    glide(this.#modulation.volume.gain, amounts.volume)
    glide(this.#tremolo.gain, 1 - amounts.volume)
    glide(this.#volume.gain, volumeToGain(patch.volume))
  }

  /** Fades out and frees everything. It can't be used after this. */
  close(time: number) {
    this.#volume.gain.setTargetAtTime(0, time, SMOOTHING)
    this.#lfo.stop(time + SMOOTHING * 10)
    this.#lfo.addEventListener('ended', () => this.#volume.disconnect())
  }

  /** Tremolo only ever turns the sound down: at full depth it swings between 0 and 1. */
  #lfoAmounts(patch: Patch) {
    const { target, depth } = audible(patch).lfo
    return {
      pitch: target === 'pitch' ? depth * VIBRATO : 0,
      filter: target === 'filter' ? depth * FILTER_SWEEP : 0,
      volume: target === 'volume' ? depth / 2 : 0,
    }
  }
}
