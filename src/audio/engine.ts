import { midiToFrequency } from '../notes'
import type { Patch } from '../patch'
import { startVoice, type Voice } from './voice'

const MAX_VOICES = 8
/** Every note lasts at least this long, in seconds, so a quick tap is still heard. */
const MIN_NOTE = 0.1

/** Loudness is heard roughly on a curve, so squaring makes the slider feel even. */
const volumeToGain = (volume: number) => volume ** 2

/**
 * Plays notes. Knows nothing about React: the UI calls these methods.
 * Each note is held by an id for whatever is playing it (a key, a finger),
 * so releasing one never cuts off another.
 */
export class SynthEngine {
  #patch: Patch
  #audio: { ctx: AudioContext; master: GainNode } | undefined
  #voices = new Map<string, { voice: Voice; startedAt: number }>()

  constructor(patch: Patch) {
    this.#patch = patch
  }

  setPatch(patch: Patch) {
    this.#patch = patch
    if (!this.#audio) return
    const { ctx, master } = this.#audio
    // Glide to the new volume, because a jump would crackle.
    master.gain.setTargetAtTime(volumeToGain(patch.volume), ctx.currentTime, 0.01)
    for (const { voice } of this.#voices.values()) voice.setWaveform(patch.waveform)
  }

  noteOn(id: string, note: number) {
    const { ctx, master } = this.#start()
    this.noteOff(id)
    const oldest = this.#voices.keys().next().value
    if (this.#voices.size >= MAX_VOICES && oldest !== undefined) this.noteOff(oldest)
    const startedAt = ctx.currentTime
    const voice = startVoice(ctx, master, {
      frequency: midiToFrequency(note),
      waveform: this.#patch.waveform,
      time: startedAt,
    })
    this.#voices.set(id, { voice, startedAt })
  }

  noteOff(id: string) {
    const playing = this.#voices.get(id)
    if (!playing) return
    this.#voices.delete(id)
    const { ctx } = this.#start()
    // Touch screens only allow sound once the finger lifts. Until then the audio
    // clock is frozen, so without a minimum the very first tap would be silent.
    playing.voice.stop(Math.max(ctx.currentTime, playing.startedAt + MIN_NOTE))
  }

  /** Browsers block audio until the user interacts, so this runs on every note. */
  #start() {
    if (!this.#audio) {
      // Without this, iPhones mute web audio when the ring switch is on silent.
      const session = (navigator as { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'

      const ctx = new AudioContext({ latencyHint: 'interactive' })
      const master = new GainNode(ctx, { gain: volumeToGain(this.#patch.volume) })
      const limiter = new DynamicsCompressorNode(ctx, { threshold: -6, ratio: 20, attack: 0.003 })
      master.connect(limiter).connect(ctx.destination)
      this.#audio = { ctx, master }
    }
    const { ctx } = this.#audio
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    return this.#audio
  }
}
