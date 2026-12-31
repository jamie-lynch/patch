import { useState } from 'react'
import { MAX_OCTAVE, MIN_OCTAVE, noteName, firstNote, OCTAVE_DOWN, OCTAVE_UP } from './notes'
import { DEFAULT_PATCH, WAVEFORMS, type Patch, type Waveform } from './patch'
import { Piano } from './Piano'
import { useKeyLabels } from './useKeyLabels'
import { useSynth } from './useSynth'

const WAVES: Record<Waveform, { name: string; path: string; sound: string }> = {
  sine: { name: 'Sine', path: 'M2 12C8 -1 14 -1 20 12S32 25 38 12', sound: 'Pure and smooth, like a whistle.' },
  triangle: { name: 'Triangle', path: 'M2 12 11 3 29 21 38 12', sound: 'Soft and mellow, a little like a flute.' },
  sawtooth: { name: 'Saw', path: 'M2 12 20 3V21L38 12', sound: 'Bright and buzzy, a little like brass or strings.' },
  square: { name: 'Square', path: 'M2 12V3H20V21H38V12', sound: 'Hollow and reedy, like an old game console.' },
}

export function App() {
  const [patch, setPatch] = useState<Patch>(DEFAULT_PATCH)
  const { held, noteOn, noteOff, octave, shiftOctave } = useSynth(patch)
  const label = useKeyLabels()

  return (
    <main>
      <h1>patch</h1>
      <p className="intro">A synthesiser that shows you how it works. Pick a waveform, then play the keys.</p>

      <div className="synth">
        <div className="panels">
          <section className="panel" aria-labelledby="oscillator">
            <h2 id="oscillator">Oscillator</h2>
            <div className="waves" role="group" aria-label="Waveform">
              {WAVEFORMS.map((waveform) => (
                <button
                  key={waveform}
                  type="button"
                  aria-pressed={patch.waveform === waveform}
                  onClick={() => setPatch({ ...patch, waveform })}
                >
                  <svg viewBox="0 0 40 24" aria-hidden="true">
                    <path d={WAVES[waveform].path} />
                  </svg>
                  {WAVES[waveform].name}
                </button>
              ))}
            </div>
            <p aria-live="polite">{WAVES[patch.waveform].sound}</p>
          </section>

          <section className="panel" aria-labelledby="output">
            <h2 id="output">Output</h2>
            <div className="slider">
              <label htmlFor="volume">Volume</label>
              <output htmlFor="volume">{Math.round(patch.volume * 100)}%</output>
              <input
                id="volume"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={patch.volume}
                aria-valuetext={`${Math.round(patch.volume * 100)}%`}
                onChange={(e) => setPatch({ ...patch, volume: e.target.valueAsNumber })}
              />
            </div>
          </section>
        </div>

        <Piano octave={octave} held={held} noteOn={noteOn} noteOff={noteOff} label={label} />

        <div className="octave">
          <p>Lowest key: {noteName(firstNote(octave))}</p>
          <button type="button" disabled={octave === MIN_OCTAVE} onClick={() => shiftOctave(-1)}>
            Octave down <kbd>{label(OCTAVE_DOWN)}</kbd>
          </button>
          <button type="button" disabled={octave === MAX_OCTAVE} onClick={() => shiftOctave(1)}>
            Octave up <kbd>{label(OCTAVE_UP)}</kbd>
          </button>
        </div>
      </div>
    </main>
  )
}
