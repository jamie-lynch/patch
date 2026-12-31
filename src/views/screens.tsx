import { useRef } from 'react'
import type { Readings } from '../audio/engine'
import { FILTER_SWEEP, VIBRATO } from '../audio/synth'
import { ENVELOPE_SWEEP, PEAK } from '../audio/voice'
import { midiToFrequency } from '../notes'
import { audible, type Patch } from '../patch'
import { decibels, filterResponse, findTrigger, fit, mixShape } from './maths'
import { path, Screen, useLive, WIDTH, type ViewProps } from './Screen'

const HEIGHT = 84
const MIDDLE = HEIGHT / 2
const POINTS = 241
/**
 * Waves are drawn over two cycles of the key being played, whatever the octave setting.
 * So raising the octave visibly packs in more waves.
 */
const CYCLES = 2
const LOWEST = 30
const HIGHEST = 18000

const waveY = (y: number) => MIDDLE - y * 34
const frequencyAt = (travel: number) => LOWEST * (HIGHEST / LOWEST) ** travel
const travelOf = (frequency: number) => Math.log(frequency / LOWEST) / Math.log(HIGHEST / LOWEST)
const ratio = (cents: number) => 2 ** (cents / 1200)

/** Where the LFO has moved a setting to at this moment, in cents. */
function lfoShift(patch: Patch, { live }: Readings, target: 'pitch' | 'filter') {
  const { lfo } = audible(patch)
  return live && lfo.target === target ? live.lfo.value * lfo.depth * (target === 'pitch' ? VIBRATO : FILTER_SWEEP) : 0
}

/** Where the LFO and the filter envelope have moved the cutoff to. */
const cutoffNow = (patch: Patch, readings: Readings) => {
  const envelope = audible(patch).filterEnvelope.amount * (readings.live?.filterEnvelope?.level ?? 0) * ENVELOPE_SWEEP
  return patch.filter.cutoff * ratio(lfoShift(patch, readings, 'filter') + envelope)
}

/** The wave at this moment: the first oscillator alone, all the sources mixed, or that mix after the filter. */
function waveNow(patch: Patch, readings: Readings, where: 'first' | 'mix' | 'filtered') {
  const filtered = where === 'filtered' && !patch.bypass.filter
  return mixShape(where === 'first' ? { ...patch, noise: 0, second: { ...patch.second, level: 0 } } : patch, {
    note: midiToFrequency(readings.note),
    bend: lfoShift(patch, readings, 'pitch'),
    cycles: CYCLES,
    points: POINTS,
    elapsed: readings.live?.elapsed ?? 0,
    ...(filtered && { filter: filterResponse(patch.filter, cutoffNow(patch, readings)) }),
  })
}

const Centre = () => <path className="guide" d={`M0 ${MIDDLE}H${WIDTH}`} />

export function OscillatorScreen(props: ViewProps) {
  const line = useRef<SVGPathElement>(null)
  useLive(props, (readings) => {
    line.current?.setAttribute('d', path(fit(waveNow(props.patch, readings, 'first'), 1.1).map(waveY)))
  })
  return (
    <Screen caption="The raw wave" label="Shape of the oscillator's wave" height={HEIGHT}>
      <Centre />
      <path ref={line} />
    </Screen>
  )
}

export function MixScreen(props: ViewProps) {
  const line = useRef<SVGPathElement>(null)
  useLive(props, (readings) => {
    line.current?.setAttribute('d', path(fit(waveNow(props.patch, readings, 'mix'), 1.1).map(waveY)))
  })
  return (
    <Screen caption="Everything that goes into the filter" label="Shape of the oscillators and noise mixed together" height={HEIGHT}>
      <Centre />
      <path ref={line} />
    </Screen>
  )
}

export function FilterWaveScreen(props: ViewProps) {
  const line = useRef<SVGPathElement>(null)
  useLive(props, (readings) => {
    line.current?.setAttribute('d', path(fit(waveNow(props.patch, readings, 'filtered'), 1.1).map(waveY)))
  })
  return (
    <Screen caption="The wave after the filter" label="Shape of the wave after the filter" height={HEIGHT}>
      <Centre />
      <path ref={line} />
    </Screen>
  )
}

const CURVE_HEIGHT = 60
/** Shows from 24 dB of boost at the top down to 36 dB of cut at the bottom. */
const gainY = (db: number) => Math.min(CURVE_HEIGHT + 2, Math.max(1, 24 - db))

export function FilterCurveScreen(props: ViewProps) {
  const line = useRef<SVGPathElement>(null)
  const fill = useRef<SVGPathElement>(null)
  const cutoffLine = useRef<SVGPathElement>(null)
  useLive(props, (readings) => {
    const cutoff = cutoffNow(props.patch, readings)
    const bypassed = props.patch.bypass.filter
    const response = filterResponse(props.patch.filter, cutoff)
    const curve = path(Array.from({ length: 121 }, (_, i) => gainY(bypassed ? 0 : decibels(response(frequencyAt(i / 120))))))
    line.current?.setAttribute('d', curve)
    fill.current?.setAttribute('d', `${curve}V${CURVE_HEIGHT + 2}H0Z`)
    cutoffLine.current?.setAttribute('d', bypassed ? '' : `M${(travelOf(cutoff) * WIDTH).toFixed(1)} 0V${CURVE_HEIGHT}`)
  })
  return (
    <Screen
      caption="What gets through, from low to high"
      label="How much of each frequency the filter lets through, with a line at the cutoff"
      height={CURVE_HEIGHT}
    >
      <path className="fill" ref={fill} />
      <path className="guide" ref={cutoffLine} />
      <path ref={line} />
    </Screen>
  )
}

/** The small version goes beside the keys, repeating the Output panel's. */
export function ScopeScreen({ small, ...props }: ViewProps & { small?: boolean }) {
  const line = useRef<SVGPathElement>(null)
  const hint = useRef<SVGTextElement>(null)
  const samples = useRef<Float32Array<ArrayBuffer> | null>(null)
  useLive(props, ({ note, live }) => {
    if (hint.current) hint.current.style.display = live ? 'none' : ''
    if (!live) return line.current?.setAttribute('d', `M0 ${MIDDLE}H${WIDTH}`)
    const { output } = live
    samples.current ??= new Float32Array(output.fftSize)
    output.getFloatTimeDomainData(samples.current)
    const span = Math.min(output.fftSize / 2, (CYCLES * output.context.sampleRate) / midiToFrequency(note))
    const start = findTrigger(samples.current, output.fftSize - Math.ceil(span))
    // One note at full volume fills the screen. Louder chords shrink to fit.
    const shape = Array.from({ length: POINTS }, (_, i) => samples.current![Math.floor(start + (i * span) / POINTS)]! / PEAK)
    line.current?.setAttribute('d', path(fit(shape, 1.1).map(waveY)))
  })
  return (
    <Screen caption={small ? 'Output' : 'The sound you hear, live'} label="Live shape of the sound" height={HEIGHT}>
      <Centre />
      <path ref={line} />
      {!small && (
        <text ref={hint} x={WIDTH / 2} y={MIDDLE - 14}>
          Play a key
        </text>
      )}
    </Screen>
  )
}

const QUIETEST = -95
const LOUDEST = -20

export function SpectrumScreen(props: ViewProps) {
  const line = useRef<SVGPathElement>(null)
  const fill = useRef<SVGPathElement>(null)
  const bins = useRef<Float32Array<ArrayBuffer> | null>(null)
  useLive(props, ({ live }) => {
    let curve = `M0 ${HEIGHT}H${WIDTH}`
    if (live) {
      const { output } = live
      bins.current ??= new Float32Array(output.frequencyBinCount)
      output.getFloatFrequencyData(bins.current)
      const binAt = (x: number) => (frequencyAt(x / WIDTH) * output.fftSize) / output.context.sampleRate
      const heights = Array.from({ length: WIDTH / 2 + 1 }, (_, i) => {
        // High up, many bins share each point. The strongest wins, so no harmonic is missed.
        let db = QUIETEST
        for (let bin = Math.floor(binAt(i * 2)); bin <= binAt(i * 2 + 2); bin++) db = Math.max(db, bins.current![bin] ?? db)
        return HEIGHT - (Math.min(1, (db - QUIETEST) / (LOUDEST - QUIETEST)) * (HEIGHT - 6))
      })
      curve = path(heights)
    }
    line.current?.setAttribute('d', curve)
    fill.current?.setAttribute('d', `${curve}V${HEIGHT}H0Z`)
  })
  return (
    <Screen caption="The frequencies in it, from low to high" label="Live strength of each frequency" height={HEIGHT}>
      <path className="fill" ref={fill} />
      <path ref={line} />
    </Screen>
  )
}

const LFO_SECONDS = 2

export function LfoScreen(props: ViewProps) {
  const line = useRef<SVGPathElement>(null)
  const dot = useRef<SVGCircleElement>(null)
  const { rate, depth } = audible(props.patch).lfo
  useLive(props, ({ live }) => {
    // The wave scrolls past a dot in the middle, which marks this moment.
    const angle = Math.asin(Math.max(-1, Math.min(1, live?.lfo.value ?? 0)))
    const now = live && !live.lfo.rising ? Math.PI - angle : angle
    const shape = Array.from({ length: 481 }, (_, i) => depth * Math.sin(now + 2 * Math.PI * rate * LFO_SECONDS * (i / 480 - 0.5)))
    line.current?.setAttribute('d', path(shape.map(waveY)))
    dot.current?.setAttribute('cy', waveY(depth * Math.sin(now)).toFixed(1))
  })
  return (
    <Screen caption="Two seconds of movement" label="How fast and how far the LFO moves" height={HEIGHT}>
      <Centre />
      <path ref={line} />
      <circle className="now" ref={dot} cx={WIDTH / 2} cy={MIDDLE} r="5" />
    </Screen>
  )
}
