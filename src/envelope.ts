/**
 * Decay and release curve towards their target, like a real synth's: fast at first,
 * then slower. After this many time constants they've covered over 99% of the way.
 */
const TIME_CONSTANTS = 5

export const timeConstant = (seconds: number) => seconds / TIME_CONSTANTS

/** The level partway through a curve that takes `seconds` to go `from` one level `to` another. */
export const curveLevel = (from: number, to: number, elapsed: number, seconds: number) =>
  to + (from - to) * Math.exp(-elapsed / timeConstant(seconds))

/** Where a sounding note has got to. */
export interface EnvelopeProgress {
  stage: 'attack' | 'decay' | 'release'
  /** 0 to 1 through the stage's time. Decay stays at 1 while the note is sustained. */
  through: number
  level: number
}
