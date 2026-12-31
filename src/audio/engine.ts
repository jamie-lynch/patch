import type { Patch } from '../patch'
import { Synth } from './synth'
import type { Voice } from './voice'

const MAX_HELD = 8
/** Notes still fading out. Long releases would otherwise pile up and strain a phone. */
const MAX_FADING = 12
const QUICK_FADE = 0.02
/** Every note is held at least this long, in seconds, so a quick tap is still heard. */
const MIN_NOTE = 0.1

/**
 * Plays notes. Knows nothing about React: the UI calls these methods.
 * Each note is held by an id for whatever is playing it (a key, a finger),
 * so releasing one never cuts off another.
 */
export class SynthEngine {
  #patch: Patch
  #audio: { ctx: AudioContext; synth: Synth } | undefined
  #held = new Map<string, { voice: Voice; startedAt: number }>()
  #fading = new Set<Voice>()

  constructor(patch: Patch) {
    this.#patch = patch
  }

  setPatch(patch: Patch) {
    this.#patch = patch
    if (!this.#audio) return
    const { ctx, synth } = this.#audio
    synth.update(patch, ctx.currentTime)
    for (const { voice } of this.#held.values()) voice.update(patch, ctx.currentTime)
  }

  noteOn(id: string, note: number) {
    const { ctx, synth } = this.#start()
    this.noteOff(id)
    const oldest = this.#held.keys().next().value
    if (this.#held.size >= MAX_HELD && oldest !== undefined) this.noteOff(oldest)
    this.#held.set(id, { voice: synth.play(note, ctx.currentTime), startedAt: ctx.currentTime })
  }

  noteOff(id: string) {
    const held = this.#held.get(id)
    if (!held) return
    this.#held.delete(id)
    const { ctx } = this.#start()
    const { voice, startedAt } = held
    // Touch screens only allow sound once the finger lifts. Until then the audio
    // clock is frozen, so without a minimum the very first tap would be silent.
    voice.release(Math.max(ctx.currentTime, startedAt + MIN_NOTE))
    this.#fading.add(voice)
    voice.onEnded(() => this.#fading.delete(voice))

    const [oldest] = this.#fading
    if (this.#fading.size > MAX_FADING && oldest) {
      this.#fading.delete(oldest)
      oldest.release(ctx.currentTime, QUICK_FADE)
    }
  }

  /** Browsers block audio until the user interacts, so this runs on every note. */
  #start() {
    if (!this.#audio) {
      // Without this, iPhones mute web audio when the ring switch is on silent.
      const session = (navigator as { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'

      const ctx = new AudioContext({ latencyHint: 'interactive' })
      const limiter = new DynamicsCompressorNode(ctx, { threshold: -6, ratio: 20, attack: 0.003 })
      limiter.connect(ctx.destination)
      this.#audio = { ctx, synth: new Synth(ctx, limiter, this.#patch) }
    }
    const { ctx } = this.#audio
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    return this.#audio
  }
}
