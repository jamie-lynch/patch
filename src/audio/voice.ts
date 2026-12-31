import type { Waveform } from '../patch'

/** Fades this short sound instant, but stop the click a sudden start or stop makes. */
export const ATTACK = 0.005
export const RELEASE = 0.03
/** Quiet enough that a chord doesn't overload the output. */
export const VOICE_LEVEL = 0.2

export interface Voice {
  setWaveform(waveform: Waveform): void
  stop(time: number): void
}

/** One sounding note. Takes any audio context, so tests can render it offline. */
export function startVoice(
  ctx: BaseAudioContext,
  output: AudioNode,
  { frequency, waveform, time }: { frequency: number; waveform: Waveform; time: number },
): Voice {
  const oscillator = new OscillatorNode(ctx, { type: waveform, frequency })
  const amp = new GainNode(ctx, { gain: 0 })
  oscillator.connect(amp).connect(output)
  amp.gain.setValueAtTime(0, time)
  amp.gain.linearRampToValueAtTime(VOICE_LEVEL, time + ATTACK)
  oscillator.start(time)
  oscillator.onended = () => amp.disconnect()

  return {
    setWaveform(next) {
      oscillator.type = next
    },
    stop(at) {
      // A quick tap can end mid-attack, so fade from the level actually reached.
      const reached = VOICE_LEVEL * Math.min(1, Math.max(0, at - time) / ATTACK)
      amp.gain.cancelScheduledValues(at)
      amp.gain.linearRampToValueAtTime(reached, at)
      amp.gain.linearRampToValueAtTime(0, at + RELEASE)
      oscillator.stop(at + RELEASE)
    },
  }
}
