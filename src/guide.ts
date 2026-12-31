import type { Change } from './patch'
import type { PresetName } from './presets'

/** The panels, in the order the sound travels, then the LFO that moves them. */
export const STAGES = { oscillator: 'Osc', second: 'Osc 2', filter: 'Filter', amplifier: 'Amp', output: 'Output', lfo: 'LFO' }
export type Stage = keyof typeof STAGES

/** Sound changes to play one after another, so the difference is easy to hear. */
export interface Demo {
  steps: Change[]
  /** Seconds to hold each note. */
  hold?: number
  /** Play a chord instead of one note. */
  chord?: boolean
  /** Put the settings back afterwards. Otherwise they stay, with the option to undo. */
  restore?: boolean
  /** The panel to show at each step. Only matters on phones, which show one at a time. */
  stages?: Stage[]
}

export interface Explanation {
  title: string
  what: string
  listen: string
  tryThis: Demo & { label: string }
}

const FILTER_ON = { bypass: { filter: false } } satisfies Change
const AMP_ON = { bypass: { amplifier: false } } satisfies Change
const LFO_ON = { bypass: { lfo: false } } satisfies Change
/** Two saws, ready to compare settings of the second. */
const TWO = { advanced: true, noise: 0 } satisfies Change

/** A low cutoff, so there's room for the filter envelope to open it. */
const SWEEP = {
  advanced: true,
  filter: { type: 'lowpass', cutoff: 300, resonance: 6 },
  bypass: { filter: false, amplifier: false, lfo: false },
} satisfies Change

const PRESET_EXPLANATIONS: Record<`preset-${PresetName}`, Explanation> = {
  'preset-Classic': {
    title: 'Classic',
    what: 'A saw wave with some of its brightness filtered off. Most synth sounds start somewhere like this.',
    listen: 'It’s plain on purpose, so whatever you change next is easy to hear.',
    tryThis: { label: 'Open the filter', steps: [{ ...FILTER_ON, filter: { cutoff: 9000 } }] },
  },
  'preset-Bass': {
    title: 'Bass',
    what: 'A square wave two octaves down. A low cutoff keeps the weight and removes the buzz.',
    listen: 'It starts at once and stops soon after you let go, which keeps a bass line tight.',
    tryThis: { label: 'Make it growl', steps: [{ ...FILTER_ON, oscillator: { waveform: 'sawtooth' }, filter: { cutoff: 900, resonance: 12 } }] },
  },
  'preset-Pad': {
    title: 'Pad',
    what: 'A slow attack and a long release, so notes swell in and melt into each other.',
    listen: 'The LFO opens and closes the filter very slowly, so a held chord never stands still.',
    tryThis: { label: 'Speed up the attack', steps: [{ ...AMP_ON, envelope: { attack: 0.005 } }], hold: 1.5, chord: true },
  },
  'preset-Pluck': {
    title: 'Pluck',
    what: 'Sustain is at zero, so the note dies away even while you hold the key, like a plucked string.',
    listen: 'Only the decay time sets how long it rings while the key is down.',
    tryThis: { label: 'Make it shorter', steps: [{ ...AMP_ON, envelope: { decay: 0.12, release: 0.1 } }], hold: 0.5 },
  },
  'preset-Organ': {
    title: 'Organ',
    what: 'A soft triangle wave that stays at full volume for as long as you hold it.',
    listen: 'The LFO turns the volume up and down, a little like an organ’s spinning speaker.',
    tryThis: { label: 'Slow the LFO down', steps: [{ ...LFO_ON, lfo: { rate: 1.2 } }], hold: 2, chord: true },
  },
  'preset-Wobble': {
    title: 'Wobble',
    what: 'A low saw wave with the LFO sweeping a resonant filter. This is the sound dubstep made famous.',
    listen: 'Watch the filter curve swing as you hear the tone open and close.',
    tryThis: { label: 'Wobble faster', steps: [{ ...LFO_ON, lfo: { rate: 7 } }], hold: 1.8 },
  },
  'preset-Brass': {
    title: 'Brass',
    what: 'Two saw waves, with the filter envelope opening the filter as each note starts. Real brass gets brighter as the player blows harder, and this copies that.',
    listen: 'Notice the “wah” at the front of each note. Try short stabs as well as long notes.',
    tryThis: { label: 'Take the “wah” away', steps: [{ ...FILTER_ON, advanced: true, filterEnvelope: { amount: 0 } }], hold: 1.2, chord: true },
  },
  'preset-Lead': {
    title: 'Lead',
    what: 'Two saw waves, slightly out of tune with each other, so one note sounds like several players.',
    listen: 'Hold a note and hear it shimmer as the waves drift in and out of step.',
    tryThis: { label: 'Take the second one away', steps: [{ advanced: true, second: { level: 0 } }], hold: 1.5 },
  },
  'preset-Clav': {
    title: 'Clav',
    what: 'A narrow pulse wave with a quick snap from the filter envelope. It’s named after the clavinet, the funky electric keyboard of the 1970s.',
    listen: 'It’s thin and nasal, so it cuts through. Short, choppy notes suit it best.',
    tryThis: { label: 'Widen the pulse', steps: [{ advanced: true, oscillator: { waveform: 'square', width: 0.5 } }], hold: 0.7 },
  },
  'preset-Wind': {
    title: 'Wind',
    what: 'Nothing but noise. The filter takes off the hiss, its resonance adds the howl, and the LFO moves both slowly up and down.',
    listen: 'Every key sounds the same, because noise has no pitch. Move Cutoff to change the weather.',
    tryThis: { label: 'Whistle through a gap', steps: [{ ...FILTER_ON, advanced: true, filter: { type: 'bandpass', resonance: 20 } }], hold: 3 },
  },
}

export const EXPLANATIONS = {
  start: {
    title: 'How a synth works',
    what: 'The oscillator makes a raw wave, the filter takes parts of it away, and the amplifier shapes its volume.',
    listen: 'Play some keys, then touch any control to find out what it does.',
    tryThis: {
      label: 'Hear it built up in stages',
      steps: [
        { bypass: { filter: true, amplifier: true, lfo: true } },
        { bypass: { filter: false, amplifier: true, lfo: true }, filter: { type: 'lowpass', cutoff: 900 } },
        { bypass: { filter: false, amplifier: false, lfo: true }, filter: { type: 'lowpass', cutoff: 900 }, envelope: { attack: 0.3, sustain: 0.6, release: 0.5 } },
        { bypass: { filter: false, amplifier: false, lfo: false }, filter: { type: 'lowpass', cutoff: 900 }, envelope: { attack: 0.3, sustain: 0.6, release: 0.5 }, lfo: { target: 'filter', depth: 0.6, rate: 4 } },
      ],
      stages: ['oscillator', 'filter', 'amplifier', 'lfo'],
      hold: 1.5,
      restore: true,
    },
  },
  shared: {
    title: 'Someone shared this sound',
    what: 'The controls are set just as they left them, so you can see how the sound was made.',
    listen: 'Play some keys to hear it, then change anything you like. The link still opens the original.',
    tryThis: { label: 'Play it', steps: [{}], hold: 1.5, restore: true },
  },
  waveform: {
    title: 'Waveform',
    what: 'The shape of the wave sets the basic character of the sound. Sharper shapes contain more high frequencies.',
    listen: 'Sine is pure, triangle is soft, saw is buzzy and square is hollow.',
    tryThis: {
      label: 'Hear all four',
      steps: (['sine', 'triangle', 'sawtooth', 'square'] as const).map((waveform) => ({ oscillator: { waveform } })),
      restore: true,
    },
  },
  octave: {
    title: 'Octave',
    what: 'Moves the pitch in big steps. Each octave up doubles the frequency, so twice as many waves fit on the screen.',
    listen: 'It’s the same note each time, only higher or lower.',
    tryThis: { label: 'Step up two octaves', steps: [-1, 0, 1].map((octave) => ({ oscillator: { octave } })), restore: true },
  },
  fineTune: {
    title: 'Fine tune',
    what: 'Nudges the pitch by less than one key. There are 100 cents between one key and the next.',
    listen: 'A small change is hard to notice alone, but it matters when you play along with something else.',
    tryThis: { label: 'Go from flat to sharp', steps: [-50, 0, 50].map((fineTune) => ({ oscillator: { fineTune } })), restore: true },
  },
  advanced: {
    title: 'More to mix',
    what: 'A second oscillator and noise now join the first on the way into the filter. The filter has an envelope of its own, and square waves have a pulse width.',
    listen: 'Everything starts at zero. Turn up Level, Noise or Amount to hear what each one adds.',
    tryThis: {
      label: 'Hear one oscillator, then two',
      steps: [0, 0.9].map((level) => ({ ...TWO, second: { waveform: 'sawtooth', octave: 0, fineTune: 12, level } })),
      stages: ['second', 'second'],
      hold: 1.6,
    },
  },
  width: {
    title: 'Pulse width',
    what: 'Sets how much of each cycle a square wave spends up. At 50% it’s even. Narrower than that, the harmonics that a square leaves out come back.',
    listen: 'It goes from hollow to thin and nasal as it narrows.',
    tryThis: {
      label: 'Narrow it in steps',
      steps: [0.5, 0.3, 0.15, 0.06].map((width) => ({ advanced: true, oscillator: { waveform: 'square', width } })),
      restore: true,
    },
  },
  amount: {
    title: 'Filter envelope amount',
    what: 'Sets how far each note moves the cutoff, and which way. Above zero the filter opens and closes again. Below zero it does the opposite.',
    listen: 'The start of each note gets a “wow” or a “pew”, which makes it sound played rather than switched on.',
    tryThis: {
      label: 'Turn it up in steps',
      steps: [0, 0.4, 0.8].map((amount) => ({ ...SWEEP, filterEnvelope: { amount, attack: 0.005, decay: 0.4, sustain: 0 } })),
      stages: ['filter', 'filter', 'filter'],
      restore: true,
    },
  },
  attack2: {
    title: 'Filter attack',
    what: 'How long the filter takes to get to the far end of its movement at the start of a note.',
    listen: 'A short attack is a snap. A slightly longer one sounds like a trumpet, which gets brighter as the player blows harder.',
    tryThis: {
      label: 'Make some brass',
      steps: [
        {
          ...SWEEP,
          oscillator: { waveform: 'sawtooth', octave: 0 },
          filter: { type: 'lowpass', cutoff: 400, resonance: 2 },
          filterEnvelope: { amount: 0.65, attack: 0.12, decay: 0.4, sustain: 0.6, release: 0.2 },
          envelope: { attack: 0.03, decay: 0.2, sustain: 0.9, release: 0.15 },
        },
      ],
      hold: 1.2,
      chord: true,
    },
  },
  decay2: {
    title: 'Filter decay',
    what: 'How long the filter takes to move back to its sustain level.',
    listen: 'Short is a click or a pluck. Long is a slow “wow”.',
    tryThis: {
      label: 'Compare short and long',
      steps: [0.1, 0.9].map((decay) => ({ ...SWEEP, filterEnvelope: { amount: 0.8, attack: 0.005, decay, sustain: 0 } })),
      hold: 1.3,
      restore: true,
    },
  },
  sustain2: {
    title: 'Filter sustain',
    what: 'How much of the movement is left while you hold the key. At 0% the filter goes all the way back to the cutoff.',
    listen: 'Higher levels leave held notes brighter.',
    tryThis: {
      label: 'Compare low and high',
      steps: [0, 0.7].map((sustain) => ({ ...SWEEP, filterEnvelope: { amount: 0.8, attack: 0.005, decay: 0.3, sustain } })),
      hold: 1.3,
      restore: true,
    },
  },
  release2: {
    title: 'Filter release',
    what: 'How long the filter takes to move back after you let go.',
    listen: 'You only hear it if the note itself is still fading, so it goes with a long release in the amplifier.',
    tryThis: {
      label: 'Compare short and long',
      steps: [0.05, 1.5].map((release) => ({
        ...SWEEP,
        filterEnvelope: { amount: 0.8, attack: 0.005, decay: 0.3, sustain: 1, release },
        envelope: { attack: 0.005, sustain: 0.8, release: 1.5 },
      })),
      hold: 0.5,
      restore: true,
    },
  },
  waveform2: {
    title: 'Second waveform',
    what: 'The second oscillator can make a different wave from the first, which gives you mixtures that neither could make alone.',
    listen: 'The same wave twice sounds thick. Two different ones sound like a new instrument.',
    tryThis: {
      label: 'Hear all four',
      steps: (['sine', 'triangle', 'sawtooth', 'square'] as const).map((waveform) => ({ ...TWO, second: { waveform, level: 0.9 } })),
      restore: true,
    },
  },
  octave2: {
    title: 'Second octave',
    what: 'Moves the second oscillator away from the first in whole octaves.',
    listen: 'An octave down adds weight underneath. An octave up adds sparkle on top.',
    tryThis: {
      label: 'Try below, together and above',
      steps: [-1, 0, 1].map((octave) => ({ ...TWO, second: { octave, level: 0.9 } })),
      hold: 1.2,
      restore: true,
    },
  },
  detune: {
    title: 'Detune',
    what: 'Sets how far out of tune the second oscillator is. The two waves drift in and out of step, so the sound swells and fades as you hold a note.',
    listen: 'A few cents shimmer slowly. More than about 30 starts to sound sour.',
    tryThis: {
      label: 'Drift further apart',
      steps: [0, 8, 35].map((fineTune) => ({ ...TWO, second: { waveform: 'sawtooth', octave: 0, fineTune, level: 1 }, oscillator: { waveform: 'sawtooth', octave: 0, fineTune: 0 } })),
      hold: 1.8,
      restore: true,
    },
  },
  level: {
    title: 'Second level',
    what: 'Sets how loud the second oscillator is. At 100% it’s as strong as the first.',
    listen: 'It’s often best a little below the first, so it’s felt more than noticed.',
    tryThis: { label: 'Bring it in slowly', steps: [0, 0.5, 1].map((level) => ({ ...TWO, second: { level } })), restore: true },
  },
  noise: {
    title: 'Noise',
    what: 'Noise is a random wave, so it holds every frequency at once and has no pitch. This sets how much of the sound is noise, and at 100% nothing else is left.',
    listen: 'A little adds breath or grit. A lot, through the filter, turns into wind, waves or drums.',
    tryThis: {
      label: 'Make some wind',
      steps: [
        {
          advanced: true,
          noise: 1,
          filter: { type: 'lowpass', cutoff: 1000, resonance: 14 },
          envelope: { attack: 0.8, decay: 0.5, sustain: 1, release: 1.5 },
          lfo: { target: 'filter', rate: 0.3, depth: 0.35 },
          bypass: { filter: false, amplifier: false, lfo: false },
        },
      ],
      hold: 4,
    },
  },
  filterType: {
    title: 'Filter type',
    what: 'Sets which frequencies get through: the low ones, the high ones, or a band in the middle.',
    listen: 'Low sounds warm and muffled, high sounds thin, and band sounds like an old telephone.',
    tryThis: {
      label: 'Compare all three',
      steps: (['lowpass', 'highpass', 'bandpass'] as const).map((type) => ({ ...FILTER_ON, filter: { type, cutoff: 1500, resonance: 6 } })),
      restore: true,
    },
  },
  cutoff: {
    title: 'Cutoff',
    what: 'Sets where the filter starts to work. With the low filter, turning it down removes brightness and rounds off the wave.',
    listen: 'This is the control synth players move most. Try sliding it while you hold a key.',
    tryThis: {
      label: 'Close it step by step',
      steps: [8000, 2500, 900, 300].map((cutoff) => ({ ...FILTER_ON, filter: { type: 'lowpass', cutoff } })),
      hold: 0.7,
      restore: true,
    },
  },
  resonance: {
    title: 'Resonance',
    what: 'Boosts the frequencies right at the cutoff. You can see it as a peak in the filter curve.',
    listen: 'As it goes up, a whistle or vowel sound appears on top of the note.',
    tryThis: {
      label: 'Make it squelch',
      steps: [{ bypass: { filter: false, lfo: false }, filter: { type: 'lowpass', cutoff: 900, resonance: 18 }, lfo: { target: 'filter', rate: 1.5, depth: 0.6 } }],
      hold: 2,
    },
  },
  attack: {
    title: 'Attack',
    what: 'How long a note takes to reach full volume.',
    listen: 'A short attack sounds struck or plucked. A long one swells in, like a bowed string.',
    tryThis: { label: 'Fade the note in', steps: [{ ...AMP_ON, envelope: { attack: 1.2 } }], hold: 2 },
  },
  decay: {
    title: 'Decay',
    what: 'How long a note takes to fall from its peak to the sustain level.',
    listen: 'It makes no difference when sustain is at 100%, because there’s nowhere to fall to.',
    tryThis: {
      label: 'Compare short and long',
      steps: [0.12, 1.2].map((decay) => ({ ...AMP_ON, envelope: { attack: 0.005, decay, sustain: 0 } })),
      hold: 1.3,
      restore: true,
    },
  },
  sustain: {
    title: 'Sustain',
    what: 'The volume a note settles at while you hold the key. The other three are times, but this one is a level.',
    listen: 'At zero the note dies away by itself. At 100% it stays at its peak until you let go.',
    tryThis: {
      label: 'Compare high and low',
      steps: [1, 0.25].map((sustain) => ({ ...AMP_ON, envelope: { attack: 0.005, decay: 0.3, sustain } })),
      hold: 1.3,
      restore: true,
    },
  },
  release: {
    title: 'Release',
    what: 'How long a note takes to fade once you let go of the key.',
    listen: 'Long releases blur notes together. Short ones keep them separate.',
    tryThis: { label: 'Let it ring', steps: [{ ...AMP_ON, envelope: { sustain: 0.8, release: 2.5 } }], hold: 0.4 },
  },
  volume: {
    title: 'Volume',
    what: 'How loud the whole synth is. It’s the last thing that happens to the sound.',
    listen: 'The wave gets taller but keeps its shape, so the character of the sound stays the same.',
    tryThis: { label: 'Compare quiet and loud', steps: [{ volume: 0.3 }, { volume: 0.7 }], restore: true },
  },
  lfoTarget: {
    title: 'LFO target',
    what: 'The LFO is a wave too slow to hear by itself. Instead, it moves another control up and down for you.',
    listen: 'Moving the pitch gives vibrato, the filter gives wobble and the volume gives tremolo.',
    tryThis: {
      label: 'Compare all three',
      steps: (['pitch', 'filter', 'volume'] as const).map((target) => ({ ...LFO_ON, lfo: { target, rate: 5, depth: target === 'pitch' ? 0.4 : 0.7 } })),
      hold: 1.4,
      restore: true,
    },
  },
  rate: {
    title: 'LFO rate',
    what: 'How fast the LFO moves. 1 Hz is one full swing every second.',
    listen: 'Slow rates drift. Fast ones shake.',
    tryThis: {
      label: 'Compare slow and fast',
      steps: [1, 4, 9].map((rate) => ({ bypass: { filter: false, lfo: false }, lfo: { target: 'filter', rate, depth: 0.7 } })),
      hold: 1.5,
      restore: true,
    },
  },
  depth: {
    title: 'LFO depth',
    what: 'How far the LFO moves its target. At 0% it does nothing.',
    listen: 'A little adds life. A lot becomes an effect.',
    tryThis: {
      label: 'Turn it up in steps',
      steps: [0, 0.35, 1].map((depth) => ({ bypass: { filter: false, lfo: false }, lfo: { target: 'filter', rate: 4, depth } })),
      hold: 1.3,
      restore: true,
    },
  },
  bypassFilter: {
    title: 'Bypass the filter',
    what: 'Sends the raw wave straight past the filter, so you can hear what it was removing.',
    listen: 'Without the low filter, the sound usually gets brighter and harsher.',
    tryThis: { label: 'Compare with and without', steps: [true, false].map((filter) => ({ bypass: { filter } })), restore: true },
  },
  bypassAmplifier: {
    title: 'Bypass the amplifier',
    what: 'Ignores the envelope, so each note is simply on or off.',
    listen: 'Everything starts and stops suddenly, like a doorbell buzzer.',
    tryThis: { label: 'Compare with and without', steps: [true, false].map((amplifier) => ({ bypass: { amplifier } })), restore: true },
  },
  bypassLfo: {
    title: 'Bypass the LFO',
    what: 'Stops the LFO moving anything, so you can hear the sound standing still.',
    listen: 'If depth is at 0%, you won’t hear a difference.',
    tryThis: {
      label: 'Compare with and without',
      steps: [true, false].map((lfo) => ({ bypass: { lfo }, lfo: { depth: 0.5 } })),
      hold: 1.3,
      restore: true,
    },
  },
  ...PRESET_EXPLANATIONS,
} satisfies Record<string, Explanation>

export type Topic = keyof typeof EXPLANATIONS
