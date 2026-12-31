import { curveLevel, type EnvelopeProgress } from '../envelope'
import type { Patch } from '../patch'
import { RANGES, toPosition, toValue, type Range } from '../range'
import { WIDTH } from './Screen'

type Envelope = Patch['envelope']
export type Handle = 'attack' | 'decay' | 'release'

export const HEIGHT = 112
const LEFT = 12
const TOP = 14
const BOTTOM = HEIGHT - 12
/** Each stage's width follows its slider, up to this much. */
const STAGE = 62
const RELEASE_AT = WIDTH - 12 - STAGE

const levelY = (level: number) => BOTTOM - level * (BOTTOM - TOP)
const width = (range: Range, value: number) => (toPosition(range, value) / range.steps) * STAGE
const valueAt = (range: Range, travel: number) =>
  toValue(range, Math.round(Math.min(1, Math.max(0, travel)) * range.steps))

function corners(envelope: Envelope) {
  const attack = LEFT + width(RANGES.attack, envelope.attack)
  const decay = attack + width(RANGES.decay, envelope.decay)
  return { attack, decay, release: RELEASE_AT + width(RANGES.release, envelope.release) }
}

export function handles(envelope: Envelope): Record<Handle, { x: number; y: number }> {
  const { attack, decay, release } = corners(envelope)
  return {
    attack: { x: attack, y: TOP },
    decay: { x: decay, y: levelY(envelope.sustain) },
    release: { x: release, y: BOTTOM },
  }
}

/** The settings that put a handle at this point. */
export function drag(handle: Handle, x: number, y: number, envelope: Envelope): Partial<Envelope> {
  if (handle === 'attack') return { attack: valueAt(RANGES.attack, (x - LEFT) / STAGE) }
  if (handle === 'release') return { release: valueAt(RANGES.release, (x - RELEASE_AT) / STAGE) }
  return {
    decay: valueAt(RANGES.decay, (x - corners(envelope).attack) / STAGE),
    sustain: valueAt(RANGES.sustain, (BOTTOM - y) / (BOTTOM - TOP)),
  }
}

export function outline(envelope: Envelope) {
  const { attack, decay, release } = corners(envelope)
  const curve = (from: number, to: number, start: number, end: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const level = curveLevel(from, to, i / 16, 1)
      return `L${(start + ((end - start) * i) / 16).toFixed(1)} ${levelY(level).toFixed(1)}`
    }).join('')
  return (
    `M${LEFT} ${BOTTOM}L${attack.toFixed(1)} ${TOP}` +
    curve(1, envelope.sustain, attack, decay) +
    curve(envelope.sustain, 0, RELEASE_AT, release)
  )
}

/** Where to mark a sounding note on the graph. */
export function position(envelope: Envelope, { stage, through, level }: EnvelopeProgress) {
  const { attack, decay, release } = corners(envelope)
  const [from, to] = { attack: [LEFT, attack], decay: [attack, decay], release: [RELEASE_AT, release] }[stage] as [number, number]
  return { x: from + (to - from) * through, y: levelY(level) }
}
