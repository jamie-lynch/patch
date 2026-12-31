import { useState } from 'react'
import { Choice, Panel, Slider } from './controls'
import { firstNote, MAX_OCTAVE, MIN_OCTAVE, noteName, OCTAVE_DOWN, OCTAVE_UP } from './notes'
import { DEFAULT_PATCH, type FilterType, type LfoTarget, type Patch, type Waveform } from './patch'
import { Piano } from './Piano'
import { RANGES } from './range'
import { useKeyLabels } from './useKeyLabels'
import { useSynth } from './useSynth'
import { EnvelopeGraph } from './views/EnvelopeGraph'
import { FilterCurveScreen, FilterWaveScreen, LfoScreen, OscillatorScreen, ScopeScreen, SpectrumScreen } from './views/screens'

const wave = (name: string, path: string) => (
  <>
    <svg viewBox="0 0 40 24" aria-hidden="true">
      <path d={path} />
    </svg>
    {name}
  </>
)
const WAVES = {
  sine: wave('Sine', 'M2 12C8 -1 14 -1 20 12S32 25 38 12'),
  triangle: wave('Triangle', 'M2 12 11 3 29 21 38 12'),
  sawtooth: wave('Saw', 'M2 12 20 3V21L38 12'),
  square: wave('Square', 'M2 12V3H20V21H38V12'),
}
const FILTERS = { lowpass: 'Low', highpass: 'High', bandpass: 'Band' }
const TARGETS = { pitch: 'Pitch', filter: 'Filter', volume: 'Volume' }

const WAVE_NOTES: Record<Waveform, string> = {
  sine: 'Pure and smooth, like a whistle.',
  triangle: 'Soft and mellow, a little like a flute.',
  sawtooth: 'Bright and buzzy, a little like brass or strings.',
  square: 'Hollow and reedy, like an old game console.',
}
const FILTER_NOTES: Record<FilterType, string> = {
  lowpass: 'Keeps the lows and removes the highs above the cutoff.',
  highpass: 'Keeps the highs and removes the lows below the cutoff.',
  bandpass: 'Keeps a slice around the cutoff and removes the rest.',
}
const LFO_NOTES: Record<LfoTarget, string> = {
  pitch: 'Moves the pitch up and down. This is vibrato.',
  filter: 'Opens and closes the filter. This is the classic wobble.',
  volume: 'Turns the volume up and down. This is tremolo.',
}

export function App() {
  const [patch, setPatch] = useState<Patch>(DEFAULT_PATCH)
  const { engine, held, noteOn, noteOff, octave, shiftOctave } = useSynth(patch)
  const label = useKeyLabels()

  const { oscillator, filter, envelope, lfo } = patch
  const view = { engine, patch, playing: held.size > 0 }
  type Section = 'oscillator' | 'filter' | 'envelope' | 'lfo'
  /** Makes a change handler for one setting, such as set('filter', 'cutoff'). */
  const set =
    <S extends Section, K extends keyof Patch[S]>(section: S, key: K) =>
    (value: Patch[S][K]) =>
      setPatch((now) => ({ ...now, [section]: { ...now[section], [key]: value } }))

  return (
    <main>
      <h1>patch</h1>
      <p className="intro">
        A synthesiser that shows you how it works. Play the keys, then change the sound as it travels from the
        oscillator to the output.
      </p>

      <div className="synth">
        <div className="path">
          <Panel title="Oscillator">
            <OscillatorScreen {...view} />
            <Choice label="Waveform" options={WAVES} value={oscillator.waveform} onChange={set('oscillator', 'waveform')} />
            <p aria-live="polite">{WAVE_NOTES[oscillator.waveform]}</p>
            <Slider label="Octave" range={RANGES.octave} value={oscillator.octave} onChange={set('oscillator', 'octave')} />
            <Slider label="Fine tune" range={RANGES.fineTune} value={oscillator.fineTune} onChange={set('oscillator', 'fineTune')} />
          </Panel>

          <Panel title="Filter">
            <FilterWaveScreen {...view} />
            <FilterCurveScreen {...view} />
            <Choice label="Filter type" options={FILTERS} value={filter.type} onChange={set('filter', 'type')} />
            <p aria-live="polite">{FILTER_NOTES[filter.type]}</p>
            <Slider label="Cutoff" range={RANGES.cutoff} value={filter.cutoff} onChange={set('filter', 'cutoff')} />
            <Slider label="Resonance" range={RANGES.resonance} value={filter.resonance} onChange={set('filter', 'resonance')} />
          </Panel>

          <Panel title="Amplifier">
            <EnvelopeGraph
              {...view}
              onChange={(change) => setPatch((now) => ({ ...now, envelope: { ...now.envelope, ...change } }))}
            />
            <p>Shapes the volume over the life of each note. Drag the dots, or use the sliders.</p>
            <Slider label="Attack" range={RANGES.attack} value={envelope.attack} onChange={set('envelope', 'attack')} />
            <Slider label="Decay" range={RANGES.decay} value={envelope.decay} onChange={set('envelope', 'decay')} />
            <Slider label="Sustain" range={RANGES.sustain} value={envelope.sustain} onChange={set('envelope', 'sustain')} />
            <Slider label="Release" range={RANGES.release} value={envelope.release} onChange={set('envelope', 'release')} />
          </Panel>

          <Panel title="Output">
            <ScopeScreen {...view} />
            <SpectrumScreen {...view} />
            <Slider
              label="Volume"
              range={RANGES.volume}
              value={patch.volume}
              onChange={(volume) => setPatch((now) => ({ ...now, volume }))}
            />
          </Panel>
        </div>

        <Panel title="LFO" className="lfo">
          <LfoScreen {...view} />
          <div>
            <Choice label="LFO target" options={TARGETS} value={lfo.target} onChange={set('lfo', 'target')} />
            <p aria-live="polite">{LFO_NOTES[lfo.target]}</p>
          </div>
          <Slider label="Rate" range={RANGES.rate} value={lfo.rate} onChange={set('lfo', 'rate')} />
          <Slider label="Depth" range={RANGES.depth} value={lfo.depth} onChange={set('lfo', 'depth')} />
        </Panel>

        <Piano octave={octave} held={held} noteOn={noteOn} noteOff={noteOff} label={label} />

        <div className="keyboard-octave">
          <p>Lowest key: {noteName(firstNote(octave))}</p>
          <button type="button" disabled={octave === MIN_OCTAVE} onClick={() => shiftOctave(-1)}>
            Keys down <kbd>{label(OCTAVE_DOWN)}</kbd>
          </button>
          <button type="button" disabled={octave === MAX_OCTAVE} onClick={() => shiftOctave(1)}>
            Keys up <kbd>{label(OCTAVE_UP)}</kbd>
          </button>
        </div>
      </div>
    </main>
  )
}
