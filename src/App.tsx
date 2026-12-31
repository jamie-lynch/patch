import { useEffect, useState } from 'react'
import { Choice, Panel, Slider } from './controls'
import { fromHash } from './link'
import { firstNote, MAX_OCTAVE, MIN_OCTAVE, noteName, OCTAVE_DOWN, OCTAVE_UP } from './notes'
import { Explained, Guide, GuideContext } from './Guide'
import { STAGES, type Stage, type Topic } from './guide'
import { DEFAULT_PATCH, merge, type Change, type FilterType, type LfoTarget, type Patch, type Waveform } from './patch'
import { Piano } from './Piano'
import { PRESET_NAMES, presetOf, PRESETS, type PresetName } from './presets'
import { RANGES } from './range'
import { Share } from './Share'
import { useDemo } from './useDemo'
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
const PRESET_LABELS = Object.fromEntries(PRESET_NAMES.map((name) => [name, name])) as Record<PresetName, string>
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

/** What the guide offers to explain when you switch panel on a phone. */
const MAIN_CONTROL: Record<Stage, Topic> = {
  oscillator: 'waveform',
  filter: 'cutoff',
  amplifier: 'attack',
  output: 'volume',
  lfo: 'lfoTarget',
}

export function App() {
  const [patch, setPatch] = useState<Patch>(() => fromHash(location.hash) ?? DEFAULT_PATCH)
  const { engine, held, noteOn, noteOff, octave, shiftOctave } = useSynth(patch)
  const [stage, setStage] = useState<Stage>('oscillator')
  const demo = useDemo({ engine, patch, setPatch, setStage, noteOn, noteOff })
  const [topic, setTopic] = useState<Topic>(() => (fromHash(location.hash) ? 'shared' : 'start'))
  const label = useKeyLabels()

  const { oscillator, filter, envelope, lfo, bypass } = patch
  const view = { engine, patch, playing: held.size > 0 }

  const { stop } = demo
  useEffect(() => {
    // Opening another link in the same tab changes the address without reloading the page.
    const open = () => {
      const shared = fromHash(location.hash)
      if (!shared) return
      stop()
      setPatch((now) => ({ ...shared, volume: now.volume }))
      setTopic('shared')
    }
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [stop])

  const edit = (change: Change) => {
    demo.stop()
    setPatch((now) => merge(now, change))
  }
  type Section = 'oscillator' | 'filter' | 'envelope' | 'lfo'
  /** Makes a change handler for one setting, such as set('filter', 'cutoff'). */
  const set =
    <S extends Section, K extends keyof Patch[S]>(section: S, key: K) =>
    (value: Patch[S][K]) =>
      edit({ [section]: { [key]: value } })
  const bypassing = (stage: keyof Patch['bypass'], topic: Topic) => ({
    on: bypass[stage],
    topic,
    toggle: () => edit({ bypass: { [stage]: !bypass[stage] } }),
  })
  const choosePreset = (name: PresetName) => {
    setTopic(`preset-${name}`)
    const { oscillator, filter, envelope, lfo, bypass } = PRESETS[name]
    // Keeps your volume, because a sudden jump in loudness is unpleasant.
    const steps = [{ oscillator, filter, envelope, lfo, bypass }]
    const sustained = name === 'Pad' || name === 'Organ'
    demo.play({ steps, chord: sustained, hold: sustained || name === 'Wobble' ? 1.8 : 0.7 }, firstNote(octave))
  }

  return (
    <GuideContext value={{ topic, setTopic }}>
      <main>
        <h1>patch</h1>
        <p className="intro">
          A synthesiser that shows you how it works. Play the keys, then change the sound as it travels from the
          oscillator to the output.
        </p>

        <div className="synth">
          <div className="presets">
            <h2>Presets</h2>
            <Choice label="Presets" options={PRESET_LABELS} value={presetOf(patch)} onChange={choosePreset} />
            <Share patch={patch} />
          </div>

          {/* Phones show one panel at a time. Wider screens show them all and hide this. */}
          <div className="stages">
            <Choice<Stage>
              label="Show"
              options={STAGES}
              value={stage}
              onChange={(next) => {
                demo.stop()
                setStage(next)
                setTopic(MAIN_CONTROL[next])
              }}
            />
          </div>

          <div className="path">
            <Panel title="Oscillator" current={stage === 'oscillator'}>
              <OscillatorScreen {...view} />
              <Explained topic="waveform">
                <Choice label="Waveform" options={WAVES} value={oscillator.waveform} onChange={set('oscillator', 'waveform')} />
              </Explained>
              <p aria-live="polite">{WAVE_NOTES[oscillator.waveform]}</p>
              <Slider label="Octave" topic="octave" range={RANGES.octave} value={oscillator.octave} onChange={set('oscillator', 'octave')} />
              <Slider label="Fine tune" topic="fineTune" range={RANGES.fineTune} value={oscillator.fineTune} onChange={set('oscillator', 'fineTune')} />
            </Panel>

            <Panel title="Filter" current={stage === 'filter'} bypass={bypassing('filter', 'bypassFilter')}>
              <FilterWaveScreen {...view} />
              <FilterCurveScreen {...view} />
              <Explained topic="filterType">
                <Choice label="Filter type" options={FILTERS} value={filter.type} onChange={set('filter', 'type')} />
              </Explained>
              <p aria-live="polite">{FILTER_NOTES[filter.type]}</p>
              <Slider label="Cutoff" topic="cutoff" range={RANGES.cutoff} value={filter.cutoff} onChange={set('filter', 'cutoff')} />
              <Slider label="Resonance" topic="resonance" range={RANGES.resonance} value={filter.resonance} onChange={set('filter', 'resonance')} />
            </Panel>

            <Panel title="Amplifier" current={stage === 'amplifier'} bypass={bypassing('amplifier', 'bypassAmplifier')}>
              <EnvelopeGraph
                {...view}
                onGrab={(handle) => setTopic(handle === 'decay' ? 'sustain' : handle)}
                onChange={(change) => edit({ envelope: change })}
              />
              <p>Shapes the volume over the life of each note. Drag the dots, or use the sliders.</p>
              <Slider label="Attack" topic="attack" range={RANGES.attack} value={envelope.attack} onChange={set('envelope', 'attack')} />
              <Slider label="Decay" topic="decay" range={RANGES.decay} value={envelope.decay} onChange={set('envelope', 'decay')} />
              <Slider label="Sustain" topic="sustain" range={RANGES.sustain} value={envelope.sustain} onChange={set('envelope', 'sustain')} />
              <Slider label="Release" topic="release" range={RANGES.release} value={envelope.release} onChange={set('envelope', 'release')} />
            </Panel>

            <Panel title="Output" current={stage === 'output'}>
              <ScopeScreen {...view} />
              <SpectrumScreen {...view} />
              <Slider
                label="Volume"
                topic="volume"
                range={RANGES.volume}
                value={patch.volume}
                onChange={(volume) => edit({ volume })}
              />
            </Panel>
          </div>

          <Panel title="LFO" current={stage === 'lfo'} className="lfo" bypass={bypassing('lfo', 'bypassLfo')}>
            <LfoScreen {...view} />
            <div>
              <Explained topic="lfoTarget">
                <Choice label="LFO target" options={TARGETS} value={lfo.target} onChange={set('lfo', 'target')} />
              </Explained>
              <p aria-live="polite">{LFO_NOTES[lfo.target]}</p>
            </div>
            <Slider label="Rate" topic="rate" range={RANGES.rate} value={lfo.rate} onChange={set('lfo', 'rate')} />
            <Slider label="Depth" topic="depth" range={RANGES.depth} value={lfo.depth} onChange={set('lfo', 'depth')} />
          </Panel>

          <Guide topic={topic} onTry={(lesson) => demo.play(lesson, firstNote(octave))} undo={demo.undo} />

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
    </GuideContext>
  )
}
