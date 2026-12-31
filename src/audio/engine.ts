import type { EnvelopeProgress } from '../envelope'
import type { Patch } from '../patch'
import { Synth } from './synth'
import type { Voice } from './voice'

const MAX_HELD = 8
/** Notes still fading out. Long releases would otherwise pile up and strain a phone. */
const MAX_FADING = 12
const QUICK_FADE = 0.02
/** Every note is held at least this long, in seconds, so a quick tap is still heard. */
const MIN_NOTE = 0.1

/** What the screens need to know about the sound right now. */
export interface Readings {
  /** The latest note played, which stays after it ends. */
  note: number
  /** The rest are only here while something is sounding. */
  live?: {
    /** The LFO's position: its value from -1 to 1, and whether that's going up. */
    lfo: { value: number; rising: boolean }
    /** Seconds since the latest note began. */
    elapsed: number
    /** The latest note's envelope, until it has faded out. */
    envelope: EnvelopeProgress | undefined
    /** The same for its filter envelope, if it has one. */
    filterEnvelope: EnvelopeProgress | undefined
    /** The sound itself, as sent to the speakers. */
    output: AnalyserNode
  }
}

interface Audio {
  ctx: AudioContext
  synth: Synth
  /** Where everything is mixed on its way to the speakers. */
  mix: AudioNode
  output: AnalyserNode
  lfo: AnalyserNode
}

/**
 * Plays notes. Knows nothing about React: the UI calls these methods.
 * Each note is held by an id for whatever is playing it (a key, a finger),
 * so releasing one never cuts off another.
 */
export class SynthEngine {
  #patch: Patch
  #audio: Audio | undefined
  #held = new Map<string, { voice: Voice; startedAt: number }>()
  #fading = new Set<Voice>()
  #latest: { note: number; voice?: Voice } = { note: 60 }
  #auditions = 0
  #lfoSamples = new Float32Array(32)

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
    const voice = synth.play(note, ctx.currentTime)
    this.#held.set(id, { voice, startedAt: ctx.currentTime })
    this.#latest = { note, voice }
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
    voice.onEnded(() => {
      this.#fading.delete(voice)
      if (this.#latest.voice === voice) this.#latest = { note: this.#latest.note }
    })

    const [oldest] = this.#fading
    if (this.#fading.size > MAX_FADING && oldest) {
      this.#fading.delete(oldest)
      oldest.release(ctx.currentTime, QUICK_FADE)
    }
  }

  /**
   * Plays one note of another sound, leaving the current settings and held notes alone.
   * Returns a way to stop it early. `onEnded` is only called if it plays to the end.
   */
  audition(patch: Patch, note: number, hold: number, onEnded: () => void) {
    const { ctx, mix } = this.#start()
    // A synth of its own, because all the notes of one synth share an LFO.
    const synth = new Synth(ctx, mix, patch)
    const voice = synth.play(note, ctx.currentTime)
    voice.release(ctx.currentTime + hold)
    this.#auditions++
    this.#latest = { note }
    let over = false
    const end = () => {
      if (over) return false
      over = true
      this.#auditions--
      synth.close(ctx.currentTime)
      return true
    }
    voice.onEnded(() => end() && onEnded())
    return () => void end()
  }

  get sounding() {
    return this.#held.size > 0 || this.#fading.size > 0 || this.#auditions > 0
  }

  readings(): Readings {
    const { note, voice } = this.#latest
    if (!this.#audio || !this.sounding) return { note }
    const { ctx, output, lfo } = this.#audio
    lfo.getFloatTimeDomainData(this.#lfoSamples)
    const before = this.#lfoSamples[0]!
    const value = this.#lfoSamples.at(-1)!
    const now = ctx.currentTime
    return { note, live: { lfo: { value, rising: value >= before }, elapsed: voice?.elapsed(ctx.currentTime) ?? 0, envelope: voice?.progress(now), filterEnvelope: voice?.filterProgress(now), output } }
  }

  /** Browsers block audio until the user interacts, so this runs on every note. */
  #start() {
    if (!this.#audio) {
      // Without this, iPhones mute web audio when the ring switch is on silent.
      const session = (navigator as { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'

      const ctx = new AudioContext({ latencyHint: 'interactive' })
      const limiter = new DynamicsCompressorNode(ctx, { threshold: -6, ratio: 20, attack: 0.003 })
      // Long enough to catch two cycles of the lowest key on the output screen.
      const output = new AnalyserNode(ctx, { fftSize: 8192, smoothingTimeConstant: 0.5 })
      const lfo = new AnalyserNode(ctx, { fftSize: 32 })
      limiter.connect(output).connect(ctx.destination)
      const synth = new Synth(ctx, limiter, this.#patch)
      synth.watchLfo(lfo)
      this.#audio = { ctx, synth, mix: limiter, output, lfo }
    }
    const { ctx } = this.#audio
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    return this.#audio
  }
}
