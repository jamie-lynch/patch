import { curveLevel, timeConstant, type EnvelopeProgress } from '../envelope'
import type { Patch } from '../patch'

type Settings = Patch['envelope']

/** Moves one audio setting along an attack, decay, sustain and release. */
export class EnvelopeCurve {
  readonly #param: AudioParam
  /** What the setting reaches at the envelope's peak. */
  readonly #peak: number
  readonly #start: number
  readonly #attack: number
  #settings: Settings
  /** What happens once the attack ends: curve `from` one level `to` another. */
  #curve: { at: number; from: number; to: number; seconds: number }
  #released = false

  /** With `settled`, it joins a note that's already under way, so it begins at the sustain level. */
  constructor(param: AudioParam, { settings, time, peak = 1, settled = false }: { settings: Settings; time: number; peak?: number; settled?: boolean }) {
    const { attack, decay, sustain } = settings
    this.#param = param
    this.#peak = peak
    this.#start = time
    this.#attack = attack
    this.#settings = settings
    if (settled) {
      this.#curve = { at: time, from: sustain, to: sustain, seconds: decay }
      param.setValueAtTime(peak * sustain, time)
      return
    }
    this.#curve = { at: time + attack, from: 1, to: sustain, seconds: decay }
    param.setValueAtTime(0, time)
    param.linearRampToValueAtTime(peak, time + attack)
    param.setTargetAtTime(peak * sustain, time + attack, timeConstant(decay))
  }

  /** Applies changed settings. The attack it started with stays. */
  update(settings: Settings, time: number) {
    if (settings.sustain !== this.#settings.sustain || settings.decay !== this.#settings.decay) {
      this.#curveTo(settings.sustain, settings.decay, Math.max(time, this.#curve.at))
    }
    this.#settings = settings
  }

  /** Heads for zero, and returns how many seconds that takes. */
  release(time: number, seconds = this.#settings.release) {
    this.#released = true
    this.#curveTo(0, seconds, time)
    return seconds
  }

  progress(time: number): EnvelopeProgress {
    const { at, seconds } = this.#curve
    const level = this.#levelAt(time)
    if (time < at) return { stage: 'attack', through: level, level }
    return { stage: this.#released ? 'release' : 'decay', through: Math.min(1, (time - at) / seconds), level }
  }

  /** The level, 0 to 1. Worked out here because browsers can't report it reliably. */
  #levelAt(time: number) {
    const { at, from, to, seconds } = this.#curve
    if (time < at) return Math.min(1, Math.max(0, time - this.#start) / this.#attack)
    return curveLevel(from, to, time - at, seconds)
  }

  #curveTo(to: number, seconds: number, at: number) {
    const from = this.#levelAt(at)
    const param = this.#param
    param.cancelScheduledValues(at)
    // Cancelling also removes an attack still in progress, so draw it again up to here.
    if (at <= this.#curve.at) param.linearRampToValueAtTime(this.#peak * from, at)
    else param.setValueAtTime(this.#peak * from, at)
    this.#curve = { at, from, to, seconds }
    param.setTargetAtTime(this.#peak * to, at, timeConstant(seconds))
  }
}
