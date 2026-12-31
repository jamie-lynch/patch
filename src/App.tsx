import { useEffect, useRef, useState } from 'react'
import { ChallengePanel } from './ChallengePanel'
import { CHALLENGES } from './challenges'
import { Choice, Panel, Slider } from './controls'
import { LessonPanel } from './LessonPanel'
import { LESSON_IDS, LESSONS, type LessonId } from './lessons'
import { fromHash } from './link'
import { firstNote, MAX_OCTAVE, MIN_OCTAVE, noteName, OCTAVE_DOWN, OCTAVE_UP } from './notes'
import { Explained, Guide, GuideContext } from './Guide'
import { STAGES, type Stage, type Topic } from './guide'
import { audible, DEFAULT_PATCH, merge, type Change, type FilterType, type LfoTarget, type Patch, type Waveform } from './patch'
import { Piano } from './Piano'
import { PRESET_NAMES, presetOf, PRESETS, SIMPLE_PRESETS, type PresetName } from './presets'
import { RANGES } from './range'
import { Share } from './Share'
import { TaskList } from './TaskPanel'
import { useChallenge } from './useChallenge'
import { useDemo } from './useDemo'
import { useDocked } from './useDocked'
import { useKeyLabels } from './useKeyLabels'
import { useLesson } from './useLesson'
import { useSynth } from './useSynth'
import { EnvelopeGraph } from './views/EnvelopeGraph'
import { FilterCurveScreen, FilterWaveScreen, LfoScreen, MixScreen, OscillatorScreen, ScopeScreen, SpectrumScreen } from './views/screens'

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
const labels = (names: PresetName[]) => Object.fromEntries(names.map((name) => [name, name])) as Record<PresetName, string>
const SIMPLE_LABELS = labels(SIMPLE_PRESETS)
const ALL_LABELS = labels(PRESET_NAMES)
/** How to play a preset when it's chosen. The rest get one short note. */
const SHOWN_OFF: Partial<Record<PresetName, { hold: number; chord?: boolean }>> = {
  Pad: { hold: 1.8, chord: true },
  Organ: { hold: 1.8, chord: true },
  Wobble: { hold: 1.8 },
  Brass: { hold: 1, chord: true },
  Lead: { hold: 1.5 },
  Wind: { hold: 3.5 },
}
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
  second: 'level',
  filter: 'cutoff',
  amplifier: 'attack',
  output: 'volume',
  lfo: 'lfoTarget',
}

const LISTS = { lessons: 'Lessons', challenges: 'Challenges' }
type List = keyof typeof LISTS

const SIMPLE_STAGES = Object.fromEntries(Object.entries(STAGES).filter(([stage]) => stage !== 'second')) as typeof STAGES

export function App() {
  const [patch, setPatch] = useState<Patch>(() => fromHash(location.hash) ?? DEFAULT_PATCH)
  const { engine, held, noteOn, noteOff, octave, shiftOctave } = useSynth(patch)
  const [stage, setStage] = useState<Stage>('oscillator')
  const demo = useDemo({ engine, patch, setPatch, setStage, noteOn, noteOff })
  const [topic, setTopic] = useState<Topic>(() => (fromHash(location.hash) ? 'shared' : 'start'))
  const label = useKeyLabels()
  const [docked, setDocked] = useDocked()

  const { oscillator, second, filter, filterEnvelope, envelope, lfo, bypass, advanced } = patch
  // The second oscillator's panel goes away with the Advanced switch, whatever turned that off.
  const shown = stage === 'second' && !advanced ? 'oscillator' : stage
  // Notes from examples don't count towards a lesson's task.
  const playing = [...held.keys()].some((id) => !id.startsWith('demo'))
  const lesson = useLesson({ patch, setPatch, setStage, playing })
  const { current } = lesson
  const challenge = useChallenge({ engine, patch, setPatch, setStage, note: firstNote(octave), playing })
  const { sounding } = challenge
  const view = { engine, patch, playing: held.size > 0 || !!sounding }

  /** The list that's open, if any. Lessons and challenges share one place on the page. */
  const [listing, setListing] = useState<List | null>(null)
  const [folded, setFolded] = useState(false)
  const openers = { lessons: useRef<HTMLButtonElement>(null), challenges: useRef<HTMLButtonElement>(null) }
  // On phones the filter envelope is below the filter, so steps about it swap the two round.
  const sweeping = current?.step.stage === 'filter' && current.step.alsoShow === 'filter'
  const doing: List | null = current ? 'lessons' : challenge.current ? 'challenges' : null
  const wasDoing = useRef(doing)
  useEffect(() => {
    // The panel that had focus has gone, so put it back where it was opened from.
    if (wasDoing.current && !doing && !listing) openers[wasDoing.current].current?.focus()
    wasDoing.current = doing
  })
  const startLesson = (id: LessonId) => {
    demo.stop()
    setListing(null)
    setFolded(false)
    lesson.start(id)
  }

  const closeList = () => {
    if (listing) openers[listing].current?.focus()
    setListing(null)
  }

  const { stop } = demo
  const leaveAll = useRef(() => {})
  useEffect(() => {
    leaveAll.current = () => {
      lesson.leave(false)
      challenge.leave(false)
    }
  })
  useEffect(() => {
    // Opening another link in the same tab changes the address without reloading the page.
    const open = () => {
      const shared = fromHash(location.hash)
      if (!shared) return
      stop()
      leaveAll.current()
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
  type Section = 'oscillator' | 'second' | 'filter' | 'filterEnvelope' | 'envelope' | 'lfo'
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
  const toggleAdvanced = () => {
    edit({ advanced: !advanced })
    setTopic(advanced ? 'start' : 'advanced')
    setStage(advanced ? 'oscillator' : 'second')
  }
  const choosePreset = (name: PresetName) => {
    setTopic(`preset-${name}`)
    const { oscillator, second, noise, filter, filterEnvelope, envelope, lfo, bypass } = PRESETS[name]
    // Keeps your volume, because a sudden jump in loudness is unpleasant.
    // Choosing a simple one leaves the Advanced switch as it is.
    const steps = [{ oscillator, second, noise, filter, filterEnvelope, envelope, lfo, bypass }]
    demo.play({ steps, hold: 0.7, ...SHOWN_OFF[name] }, firstNote(octave))
  }

  // During a lesson the marked control is the one the task needs, not the last one touched.
  // In a challenge it's the one a hint gives away.
  const { hint } = challenge.current ?? {}
  const guide = {
    topic: current ? current.control : doing ? (hint?.exact ? hint.topic : undefined) : topic,
    setTopic(next: Topic) {
      setTopic(next)
      setFolded(true)
    },
  }

  return (
    <GuideContext value={guide}>
      <main>
        <div className="title">
          <h1>patch</h1>
          {!doing && (
            <button type="button" className="advanced" aria-pressed={advanced} onClick={toggleAdvanced}>
              Advanced
            </button>
          )}
          {!doing &&
            (Object.keys(LISTS) as List[]).map((list) => (
              <button
                key={list}
                type="button"
                ref={openers[list]}
                aria-expanded={listing === list}
                onClick={() => setListing(listing === list ? null : list)}
              >
                {LISTS[list]}
              </button>
            ))}
        </div>
        <p className="intro">
          A synthesiser that shows you how it works. Play the keys, then change the sound as it travels from the
          oscillator to the output.
        </p>

        <div className={`synth ${doing ? 'learning' : ''} ${sweeping ? 'sweeping' : ''}`}>
          {current ? (
            <LessonPanel
              key={current.lesson.title}
              current={current}
              folded={folded}
              setFolded={setFolded}
              onTry={(example) => demo.play(example, firstNote(octave))}
              onNext={() => {
                demo.stop()
                setFolded(false)
                if (!current.next()) setListing('lessons')
              }}
              onBack={() => {
                demo.stop()
                setFolded(false)
                current.back?.()
              }}
              onLeave={() => {
                demo.stop()
                lesson.leave()
              }}
            />
          ) : challenge.current ? (
            <ChallengePanel
              key={challenge.current.id}
              current={challenge.current}
              folded={folded}
              setFolded={setFolded}
              onNext={() => {
                setFolded(false)
                if (challenge.current?.next) return challenge.current.next()
                challenge.leave()
                setListing('challenges')
              }}
              onLeave={() => challenge.leave()}
            />
          ) : listing === 'lessons' ? (
            <TaskList key={listing} title="Lessons" items={LESSONS} finished={lesson.finished} onStart={startLesson} onClose={closeList} />
          ) : listing === 'challenges' ? (
            <TaskList
              key={listing}
              title="Challenges"
              items={CHALLENGES}
              finished={challenge.finished}
              onStart={(id) => {
                demo.stop()
                setListing(null)
                setFolded(false)
                challenge.start(id)
              }}
              onClose={closeList}
            />
          ) : (
            <div className="presets">
              <h2>Presets</h2>
              <Choice label="Presets" options={advanced ? ALL_LABELS : SIMPLE_LABELS} value={presetOf(patch)} onChange={choosePreset} />
              <Share patch={patch} />
            </div>
          )}

          {/* Phones show one panel at a time. Wider screens show them all and hide this. */}
          <div className="stages">
            <Choice<Stage>
              label="Show"
              options={advanced ? STAGES : SIMPLE_STAGES}
              value={shown}
              onChange={(next) => {
                demo.stop()
                setStage(next)
                setTopic(MAIN_CONTROL[next])
              }}
            />
          </div>

          <div className="path">
            <Panel title="Oscillator" current={shown === 'oscillator'}>
              <OscillatorScreen {...view} />
              {current?.step.alsoShow === 'frequencies' && (
                <div className="beside">
                  <SpectrumScreen {...view} />
                </div>
              )}
              <Explained topic="waveform">
                <Choice label="Waveform" options={WAVES} value={oscillator.waveform} onChange={set('oscillator', 'waveform')} />
              </Explained>
              <p aria-live="polite">{WAVE_NOTES[oscillator.waveform]}</p>
              <Slider label="Octave" topic="octave" range={RANGES.octave} value={oscillator.octave} onChange={set('oscillator', 'octave')} />
              <Slider label="Fine tune" topic="fineTune" range={RANGES.fineTune} value={oscillator.fineTune} onChange={set('oscillator', 'fineTune')} />
              {advanced && oscillator.waveform === 'square' && (
                <Slider label="Pulse width" topic="width" range={RANGES.width} value={oscillator.width} onChange={set('oscillator', 'width')} />
              )}
            </Panel>

            <Panel title="Filter" className="filter" current={shown === 'filter'} bypass={bypassing('filter', 'bypassFilter')}>
              <FilterWaveScreen {...view} />
              <FilterCurveScreen {...view} />
              <Explained topic="filterType">
                <Choice label="Filter type" options={FILTERS} value={filter.type} onChange={set('filter', 'type')} />
              </Explained>
              <p aria-live="polite">{FILTER_NOTES[filter.type]}</p>
              <Slider label="Cutoff" topic="cutoff" range={RANGES.cutoff} value={filter.cutoff} onChange={set('filter', 'cutoff')} />
              <Slider label="Resonance" topic="resonance" range={RANGES.resonance} value={filter.resonance} onChange={set('filter', 'resonance')} />
            </Panel>

            <Panel title="Amplifier" current={shown === 'amplifier'} bypass={bypassing('amplifier', 'bypassAmplifier')}>
              <EnvelopeGraph
                {...view}
                caption="Volume over the life of a note"
                label="Volume envelope"
                envelope={audible(patch).envelope}
                progress={(live) => live.envelope}
                fixed={bypass.amplifier}
                onGrab={(handle) => guide.setTopic(handle === 'decay' ? 'sustain' : handle)}
                onChange={(change) => edit({ envelope: change })}
              />
              <p>Shapes the volume over the life of each note. Drag the dots, or use the sliders.</p>
              <Slider label="Attack" topic="attack" range={RANGES.attack} value={envelope.attack} onChange={set('envelope', 'attack')} />
              <Slider label="Decay" topic="decay" range={RANGES.decay} value={envelope.decay} onChange={set('envelope', 'decay')} />
              <Slider label="Sustain" topic="sustain" range={RANGES.sustain} value={envelope.sustain} onChange={set('envelope', 'sustain')} />
              <Slider label="Release" topic="release" range={RANGES.release} value={envelope.release} onChange={set('envelope', 'release')} />
            </Panel>

            <Panel title="Output" current={shown === 'output'}>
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

          {advanced && (
            <Panel title="Second oscillator and noise" current={shown === 'second'} className="second">
              <MixScreen {...view} />
              <div>
                <Explained topic="waveform2">
                  <Choice label="Second waveform" options={WAVES} value={second.waveform} onChange={set('second', 'waveform')} />
                </Explained>
              </div>
              <div>
                <Slider label="Level" topic="level" range={RANGES.level} value={second.level} onChange={set('second', 'level')} />
                <Slider label="Detune" topic="detune" range={RANGES.fineTune} value={second.fineTune} onChange={set('second', 'fineTune')} />
              </div>
              <div>
                <Slider label="Octave" topic="octave2" range={RANGES.octave} value={second.octave} onChange={set('second', 'octave')} />
                <Slider label="Noise" topic="noise" range={RANGES.noise} value={patch.noise} onChange={(noise) => edit({ noise })} />
              </div>
            </Panel>
          )}

          {/* On phones this shares the filter's tab, since there's no room for another. */}
          {advanced && (
            <Panel title="Filter envelope" current={shown === 'filter'} className={bypass.filter ? 'second bypassed' : 'second'}>
              <EnvelopeGraph
                {...view}
                caption="Cutoff over the life of a note"
                label="Filter envelope"
                envelope={filterEnvelope}
                progress={(live) => live.filterEnvelope}
                onGrab={(handle) => guide.setTopic(handle === 'decay' ? 'sustain2' : `${handle}2`)}
                onChange={(change) => edit({ filterEnvelope: change })}
              />
              {sweeping && (
                <div className="beside">
                  <FilterCurveScreen {...view} />
                </div>
              )}
              <div>
                <Slider label="Amount" topic="amount" range={RANGES.amount} value={filterEnvelope.amount} onChange={set('filterEnvelope', 'amount')} />
                <p>Opens the filter as each note starts, then lets it close. Below zero, it closes first.</p>
              </div>
              <div>
                <Slider label="Attack" topic="attack2" range={RANGES.attack} value={filterEnvelope.attack} onChange={set('filterEnvelope', 'attack')} />
                <Slider label="Decay" topic="decay2" range={RANGES.decay} value={filterEnvelope.decay} onChange={set('filterEnvelope', 'decay')} />
              </div>
              <div>
                <Slider label="Sustain" topic="sustain2" range={RANGES.sustain} value={filterEnvelope.sustain} onChange={set('filterEnvelope', 'sustain')} />
                <Slider label="Release" topic="release2" range={RANGES.release} value={filterEnvelope.release} onChange={set('filterEnvelope', 'release')} />
              </div>
            </Panel>
          )}

          <Panel title="LFO" current={shown === 'lfo'} className="lfo" bypass={bypassing('lfo', 'bypassLfo')}>
            <LfoScreen {...view} />
            {current?.step.alsoShow === 'filter' && (
              <div className="beside">
                <FilterCurveScreen {...view} />
              </div>
            )}
            <div>
              <Explained topic="lfoTarget">
                <Choice label="LFO target" options={TARGETS} value={lfo.target} onChange={set('lfo', 'target')} />
              </Explained>
              <p aria-live="polite">{LFO_NOTES[lfo.target]}</p>
            </div>
            <Slider label="Rate" topic="rate" range={RANGES.rate} value={lfo.rate} onChange={set('lfo', 'rate')} />
            <Slider label="Depth" topic="depth" range={RANGES.depth} value={lfo.depth} onChange={set('lfo', 'depth')} />
          </Panel>

          {!doing && (
            <Guide
              topic={topic}
              onTry={(example) => demo.play(example, firstNote(octave))}
              undo={demo.undo}
              onFirstLesson={() => startLesson(LESSON_IDS[0]!)}
            />
          )}

          {/* Stays at the bottom of the window, so the keys and the output are always in view. */}
          <div className={docked ? 'dock docked' : 'dock'}>
            <Piano octave={octave} held={sounding ? new Map(held).set('audition', sounding.note) : held} noteOn={noteOn} noteOff={noteOff} label={label} />
            <div className="monitor" aria-hidden="true">
              <ScopeScreen {...view} small />
            </div>
          </div>

          <div className="keyboard-octave">
            <p>Lowest key: {noteName(firstNote(octave))}</p>
            <button type="button" className="keep" aria-pressed={docked} onClick={() => setDocked(!docked)}>
              Keep keys in view
            </button>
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
