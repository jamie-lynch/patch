import type { Demo, Stage, Topic } from './guide'
import type { Change, Patch } from './patch'

export interface Step {
  title: string
  text: string
  /** The sound each step starts from, so going back or skipping always works. */
  setup: Change
  /** The panel phones show for this step. */
  stage: Stage
  /** On phones, also show the frequencies beside the raw wave, as they're normally on another tab. */
  frequencies?: boolean
  example?: Demo & { label: string }
  task: {
    text: string
    /** The control to mark. */
    control?: Topic
    /** Checked while the learner holds a key, so they always hear what they changed. */
    done(patch: Patch, atStart: Patch): boolean
  }
  /** Shown once the task is done: what just happened, and why. */
  result: string
}

export interface Lesson {
  title: string
  summary: string
  steps: Step[]
}

/** A bare sine wave that starts and stops cleanly, with nothing else going on. */
const PLAIN = {
  oscillator: { waveform: 'sine', octave: 0, fineTune: 0 },
  filter: { type: 'lowpass', cutoff: 16000, resonance: 0 },
  envelope: { attack: 0.01, decay: 0.1, sustain: 1, release: 0.1 },
  lfo: { rate: 5, depth: 0, target: 'pitch' },
  bypass: { filter: true, amplifier: false, lfo: false },
} satisfies Change

const plain = (oscillator: Change['oscillator'] = {}): Change => ({
  ...PLAIN,
  oscillator: { ...PLAIN.oscillator, ...oscillator },
})

const SAW_THEN_SQUARE = {
  label: 'Compare saw and square',
  steps: [{ oscillator: { waveform: 'sawtooth' } }, { oscillator: { waveform: 'square' } }],
  hold: 1.4,
  restore: true,
} satisfies Step['example']

export const LESSONS = {
  waves: {
    title: 'What is a sound wave?',
    summary: 'What the wiggly line means, and how it sets the pitch, loudness and character of a sound.',
    steps: [
      {
        title: 'Sound is movement',
        text: 'Sound is air shaking back and forth, very fast. A speaker makes sound by pushing the air with that same movement, and the Output screen draws it as a line.',
        setup: plain(),
        stage: 'output',
        task: { text: 'Hold any key and watch the Output screen.', done: () => true },
        result: 'That line is the speaker moving out and back. You’re seeing only a few thousandths of a second.',
      },
      {
        title: 'Faster waves sound higher',
        text: 'The more often a wave repeats, the higher we hear it. The screens zoom to fit whichever key you play, so to see this happen, use the Octave slider.',
        setup: plain(),
        stage: 'oscillator',
        task: {
          text: 'Move Octave above 0, then hold a key.',
          control: 'octave',
          done: ({ oscillator }) => oscillator.octave > 0,
        },
        result: 'More waves now fit in the same space. Every octave up makes the wave repeat twice as often.',
      },
      {
        title: 'Taller waves sound louder',
        text: 'The height of a wave is how far the speaker moves. A bigger movement pushes more air, so it sounds louder.',
        setup: plain(),
        stage: 'output',
        task: {
          text: 'Hold a key while you move Volume up or down.',
          control: 'volume',
          done: ({ volume }, atStart) => Math.abs(volume - atStart.volume) >= 0.15,
        },
        result: 'The wave changed height, but it still repeats just as often. So the note sounds louder or quieter, not higher or lower.',
      },
      {
        title: 'The shape sets the character',
        text: 'A flute and a violin can play the same note equally loudly and still sound different. That’s because their waves have different shapes.',
        setup: plain(),
        stage: 'oscillator',
        task: {
          text: 'Pick a waveform other than Sine, then hold a key.',
          control: 'waveform',
          done: ({ oscillator }) => oscillator.waveform !== 'sine',
        },
        result: 'Same note, new character. So spacing sets the pitch, height sets the loudness and shape sets the character. Those are the three things a synth controls.',
      },
    ],
  },
  harmonics: {
    title: 'Why does a square wave sound hollow?',
    summary: 'The hidden notes inside every sound, and what happens when some are missing.',
    steps: [
      {
        title: 'One wave, one frequency',
        text: 'The lower Output screen shows which frequencies are in a sound, from low on the left to high on the right. A sine is the simplest sound there is.',
        setup: plain(),
        stage: 'output',
        task: { text: 'Hold a key and look at the frequencies.', done: () => true },
        result: 'There’s a single spike, because a sine wave contains just one frequency.',
      },
      {
        title: 'A saw is many sines at once',
        text: 'Any repeating wave can be made by adding sine waves together. Each of those sines is called a harmonic, and each one adds a spike.',
        setup: plain(),
        stage: 'oscillator',
        frequencies: true,
        task: {
          text: 'Switch to Saw, then hold a key and look at the frequencies.',
          control: 'waveform',
          done: ({ oscillator }) => oscillator.waveform === 'sawtooth',
        },
        result: 'Now there’s a whole row of spikes, at 2, 3, 4 times the lowest one and so on. All those high harmonics are what make a saw so bright.',
      },
      {
        title: 'A square has gaps',
        text: 'A square wave is made of harmonics too, but it doesn’t have all of them. Watch the row of spikes as you switch.',
        setup: plain({ waveform: 'sawtooth' }),
        stage: 'oscillator',
        frequencies: true,
        example: SAW_THEN_SQUARE,
        task: {
          text: 'Switch to Square, then hold a key.',
          control: 'waveform',
          done: ({ oscillator }) => oscillator.waveform === 'square',
        },
        result: 'Every second spike has gone, leaving only 1, 3, 5, 7 and so on. Those gaps are the hollowness you hear. The low notes of a clarinet sound hollow for much the same reason.',
      },
      {
        title: 'Same gaps, softer sound',
        text: 'A triangle has the same gaps as a square, yet it sounds much gentler. See if you can spot why.',
        setup: plain({ waveform: 'square' }),
        stage: 'oscillator',
        frequencies: true,
        task: {
          text: 'Switch to Triangle, then hold a key and compare the spikes.',
          control: 'waveform',
          done: ({ oscillator }) => oscillator.waveform === 'triangle',
        },
        result: 'The spikes are in the same places, but the high ones are far shorter. Which harmonics are there matters, and so does how strong they are.',
      },
      {
        title: 'Taking harmonics away',
        text: 'If harmonics make the character of a sound, removing some should change it. That’s the filter’s job. It’s switched on now, but it’s set to let everything through.',
        setup: { ...plain({ waveform: 'square' }), bypass: { filter: false, amplifier: false, lfo: false } },
        stage: 'filter',
        task: {
          text: 'Hold a key and slide Cutoff down below 350 Hz.',
          control: 'cutoff',
          done: ({ filter }) => filter.cutoff < 350,
        },
        result: 'The high harmonics are nearly gone, so the square has become almost a sine. Starting with a rich wave and filtering parts away is how most classic synths make their sounds.',
      },
    ],
  },
} satisfies Record<string, Lesson>

export type LessonId = keyof typeof LESSONS
export const LESSON_IDS = Object.keys(LESSONS) as LessonId[]
