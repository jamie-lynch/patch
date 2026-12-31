import type { Demo, Stage, Topic } from './guide'
import { merge, type Change, type Patch } from './patch'

export interface Step {
  title: string
  text: string
  /**
   * The sound each step starts from, so going back or skipping always works.
   * A function can keep choices the learner made in earlier steps.
   */
  setup: Change | ((now: Patch) => Change)
  /** The panel phones show for this step. */
  stage: Stage
  /** On phones, a screen to borrow from another tab, because the step talks about it. */
  alsoShow?: 'frequencies' | 'filter'
  example?: Demo & { label: string }
  task: {
    text: string
    /** The control to mark. */
    control?: Topic
    /** Checked while the learner holds a key, so they always hear what they changed. */
    done(patch: Patch, atStart: Patch): boolean
    /** Help on request, for tasks that leave the choice of control to the learner. */
    hint?: { text: string; control: Topic }
  }
  /** Shown once the task is done: what just happened, and why. */
  result: string
}

export interface Lesson {
  title: string
  summary: string
  steps: Step[]
  /** Keep the finished sound, rather than going back to the one from before the lesson. */
  keepsSound?: boolean
}

export const startingSound = ({ setup }: Step, now: Patch) => merge(now, typeof setup === 'function' ? setup(now) : setup)

/** A bare sine wave that starts and stops cleanly, with nothing else going on. */
const PLAIN = {
  oscillator: { waveform: 'sine', octave: 0, fineTune: 0 },
  filter: { type: 'lowpass', cutoff: 16000, resonance: 0 },
  envelope: { attack: 0.01, decay: 0.1, sustain: 1, release: 0.1 },
  lfo: { rate: 5, depth: 0, target: 'pitch' },
  bypass: { filter: true, amplifier: false, lfo: false },
  advanced: false,
} satisfies Change

const plain = (oscillator: Change['oscillator'] = {}): Change => ({
  ...PLAIN,
  oscillator: { ...PLAIN.oscillator, ...oscillator },
})

/** A saw through the filter, which is where most of the later lessons start. */
const SAW = {
  ...PLAIN,
  oscillator: { waveform: 'sawtooth', octave: 0, fineTune: 0 },
  bypass: { filter: false, amplifier: false, lfo: false },
} satisfies Change
const filtered = (filter: Change['filter']): Change => ({ ...SAW, filter: { ...SAW.filter, ...filter } })
const shaped = (envelope: Change['envelope']): Change => ({
  ...filtered({ cutoff: 2500 }),
  envelope: { attack: 0.005, decay: 0.3, sustain: 1, release: 0.1, ...envelope },
})
const moving = (lfo: Change['lfo'], filter: Change['filter'] = { cutoff: 2500 }): Change => ({
  ...filtered(filter),
  lfo: { ...SAW.lfo, ...lfo },
})

// What counts as finishing each part of the bass, and so what later steps can keep.
const isRich = ({ oscillator }: Patch) => oscillator.waveform === 'sawtooth' || oscillator.waveform === 'square'
const isDark = ({ filter, bypass }: Patch) => filter.type === 'lowpass' && filter.cutoff <= 1000 && !bypass.filter
const isTight = ({ envelope }: Patch) => envelope.attack <= 0.03 && envelope.release <= 0.25
const isPunchy = ({ envelope }: Patch) => envelope.sustain >= 0.1 && envelope.sustain <= 0.75 && envelope.decay <= 0.6

/** The bass after some number of parts: the learner's version of each, or ours if they skipped it. */
const bass = (parts: 2 | 3 | 4 | 5) => (now: Patch): Change => ({
  ...SAW,
  oscillator: { waveform: isRich(now) ? now.oscillator.waveform : 'sawtooth', octave: -2, fineTune: 0 },
  filter: parts < 3 ? SAW.filter : isDark(now) ? now.filter : { type: 'lowpass', cutoff: 500, resonance: 4 },
  envelope: {
    ...(parts < 4 ? { attack: 0.25, release: 1.2 } : isTight(now) ? { attack: now.envelope.attack, release: now.envelope.release } : { attack: 0.005, release: 0.12 }),
    ...(parts < 5 ? { decay: 0.3, sustain: 1 } : isPunchy(now) ? { decay: now.envelope.decay, sustain: now.envelope.sustain } : { decay: 0.3, sustain: 0.5 }),
  },
})

/** Whether anything but the volume is different. */
const changed = (patch: Patch, atStart: Patch) => JSON.stringify({ ...patch, volume: 0 }) !== JSON.stringify({ ...atStart, volume: 0 })

/** The advanced controls, all on show but none of them doing anything yet. */
const ADVANCED = {
  ...SAW,
  oscillator: { ...SAW.oscillator, width: 0.5 },
  second: { waveform: 'sawtooth', octave: 0, fineTune: 0, level: 0 },
  noise: 0,
  filterEnvelope: { amount: 0, attack: 0.005, decay: 0.4, sustain: 0, release: 0.1 },
  advanced: true,
} satisfies Change
const pair = (second: Change['second']): Change => ({
  ...ADVANCED,
  filter: { ...ADVANCED.filter, cutoff: 6000 },
  second: { ...ADVANCED.second, level: 1, ...second },
})

// The parts of the plucky bass, and what counts as finishing each.
const isSweeping = ({ filterEnvelope }: Patch) => filterEnvelope.amount >= 0.395
const isSnappy = ({ filterEnvelope }: Patch) => filterEnvelope.decay <= 0.25
const isRubbery = ({ filter }: Patch) => filter.resonance >= 10
const isPlucked = ({ envelope }: Patch) => envelope.sustain <= 0.205
const isThick = ({ second }: Patch) => second.level >= 0.495

/** The plucky bass after some number of parts: the learner's version of each, or ours if they skipped it. */
const plucky = (parts: 0 | 1 | 2 | 3 | 4 | 5) => (now: Patch): Change => ({
  ...ADVANCED,
  oscillator: { ...ADVANCED.oscillator, octave: -1 },
  filter: { type: 'lowpass', cutoff: 300, resonance: parts < 3 ? 2 : isRubbery(now) ? now.filter.resonance : 12 },
  filterEnvelope: {
    ...ADVANCED.filterEnvelope,
    amount: parts < 1 ? 0 : isSweeping(now) ? now.filterEnvelope.amount : 0.6,
    decay: parts < 1 ? 0.4 : parts < 2 ? 1.2 : isSnappy(now) ? now.filterEnvelope.decay : 0.18,
  },
  envelope: { attack: 0.005, decay: 0.6, sustain: parts < 4 ? 1 : isPlucked(now) ? now.envelope.sustain : 0.1, release: 0.12 },
  second: { waveform: 'sawtooth', octave: -2, fineTune: 5, level: parts < 5 ? 0 : isThick(now) ? now.second.level : 0.7 },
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
        alsoShow: 'frequencies',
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
        alsoShow: 'frequencies',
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
        alsoShow: 'frequencies',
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
  filter: {
    title: 'Carving sound with a filter',
    summary: 'Low, high and band filters, and the resonance that gives synths their famous sweep.',
    steps: [
      {
        title: 'The cutoff is a dividing line',
        text: 'A saw wave has plenty of harmonics to remove. The filter is set to Low, so it keeps what’s below the cutoff and fades out what’s above. Look at the curve: whatever sits under it gets through.',
        setup: filtered({}),
        stage: 'filter',
        task: {
          text: 'Hold a key and slide Cutoff down below 800 Hz.',
          control: 'cutoff',
          done: ({ filter }) => filter.cutoff < 800,
        },
        result: 'The slope moved left and took the high harmonics with it. That’s why the sound went dark and the wave lost its sharp corners.',
      },
      {
        title: 'High does the opposite',
        text: 'The same dividing line can work the other way round, keeping the highs and fading out the lows.',
        setup: filtered({ cutoff: 1500 }),
        stage: 'filter',
        task: {
          text: 'Switch the filter to High, then hold a key.',
          control: 'filterType',
          done: ({ filter }) => filter.type === 'highpass',
        },
        result: 'The sound is thin, because the filter took away its weight. You can still tell which note it is, though: your brain works out the missing low part from the harmonics that are left.',
      },
      {
        title: 'Band keeps a slice',
        text: 'The third type removes both ends and keeps only what’s near the cutoff.',
        setup: filtered({ type: 'highpass', cutoff: 1500, resonance: 6 }),
        stage: 'filter',
        task: {
          text: 'Switch the filter to Band, then hold a key.',
          control: 'filterType',
          done: ({ filter }) => filter.type === 'bandpass',
        },
        result: 'It sounds like an old telephone, and for the same reason: those phone lines only carried the middle of a voice.',
      },
      {
        title: 'Resonance rings at the cutoff',
        text: 'Resonance boosts the frequencies right at the dividing line. It’s at zero now, so the curve is smooth.',
        setup: filtered({ cutoff: 1000 }),
        stage: 'filter',
        task: {
          text: 'Turn Resonance up above 12 dB, then hold a key.',
          control: 'resonance',
          done: ({ filter }) => filter.resonance > 12,
        },
        result: 'The curve has grown a peak. The harmonics under it now stand out from the rest, and that’s the whistle you hear on top of the note.',
      },
      {
        title: 'Now move it',
        text: 'A still filter changes the tone. A moving one is what people think of as “that synth sound”.',
        setup: filtered({ cutoff: 250, resonance: 14 }),
        stage: 'filter',
        task: {
          text: 'Hold a key and slide Cutoff slowly up past 3 kHz.',
          control: 'cutoff',
          done: ({ filter }) => filter.cutoff > 3000,
        },
        result: 'As the peak passes each harmonic, it picks that one out before moving to the next. You’ve probably heard this sweep in plenty of dance tracks. In the LFO lesson, you’ll make it happen by itself.',
      },
    ],
  },
  envelope: {
    title: 'Shaping a note',
    summary: 'Attack, decay, sustain and release: how one wave can be a pluck, an organ or a pad.',
    steps: [
      {
        title: 'Just on and off',
        text: 'Without any shaping, a note is simply on while you hold the key and off when you let go. The amplifier is bypassed so you can hear that.',
        setup: { ...shaped({}), bypass: { filter: false, amplifier: true, lfo: false } },
        stage: 'amplifier',
        task: { text: 'Hold a key for a moment, then let go.', done: () => true },
        result: 'It’s like a buzzer. Real instruments change in loudness all the way through a note, and an amplifier can copy that.',
      },
      {
        title: 'Attack: how it begins',
        text: 'The amplifier is back on. Attack is the time a note takes to reach full volume. It’s almost zero now, so notes start at once.',
        setup: shaped({}),
        stage: 'amplifier',
        task: {
          text: 'Raise Attack above 500 ms, then hold a key.',
          control: 'attack',
          done: ({ envelope }) => envelope.attack > 0.5,
        },
        result: 'The note swells in, like a bow starting to move across a string. Follow the yellow dot up the slope as you play.',
      },
      {
        title: 'Decay and sustain: the middle',
        text: 'After its peak, a note can drop to a lower level and stay there. Sustain is that level, and decay is how long it takes to get down to it.',
        setup: shaped({}),
        stage: 'amplifier',
        task: {
          text: 'Turn Sustain down below 30%, then hold a key.',
          control: 'sustain',
          done: ({ envelope }) => envelope.sustain < 0.295,
        },
        result: 'Now each note has a loud start and a quieter body. That start is what makes a sound punchy.',
      },
      {
        title: 'Make a pluck',
        text: 'A plucked string can’t be held. It starts to fade as soon as you let it go. You can do that here with one control.',
        setup: shaped({ sustain: 0.4, decay: 0.6 }),
        stage: 'amplifier',
        task: {
          text: 'Turn Sustain all the way down to 0%, then keep a key held.',
          control: 'sustain',
          done: ({ envelope }) => envelope.sustain < 0.005,
        },
        result: 'The note dies away even with the key still down. There’s no level left to hold, so decay alone sets how long it lasts.',
      },
      {
        title: 'Release: how it ends',
        text: 'Release is the time a note takes to fade after you let go. It’s very short now, so notes stop dead.',
        setup: shaped({ sustain: 0.7, release: 0.03 }),
        stage: 'amplifier',
        task: {
          text: 'Raise Release above 1 second, then play a key and let go.',
          control: 'release',
          done: ({ envelope }) => envelope.release > 1,
        },
        result: 'After you let go, the note rings on, as if you were in a big room. Play a few keys in a row and they’ll overlap.',
      },
      {
        title: 'Turn a pluck into a pad',
        text: 'Here’s the pluck again. A pad is its opposite: a soft sound that drifts in, holds and drifts away. You know every control you need.',
        setup: shaped({ sustain: 0, decay: 0.5, release: 0.2 }),
        stage: 'amplifier',
        task: {
          text: 'Set Attack above 400 ms, Sustain above 60% and Release above 1 second. Then hold a chord.',
          done: ({ envelope }) => envelope.attack > 0.4 && envelope.sustain > 0.6 && envelope.release > 1,
        },
        result: 'The wave and the filter never changed, yet it sounds like a different instrument. That’s how much the shape of a note matters.',
      },
    ],
  },
  lfo: {
    title: 'Bringing it to life with the LFO',
    summary: 'Vibrato, tremolo and wobble, all from one slow wave that moves the controls for you.',
    steps: [
      {
        title: 'A wave you don’t hear',
        text: 'LFO stands for low-frequency oscillator. It makes a wave, but one that’s too slow to hear as a note. Instead it moves another control up and down. Here that’s the pitch, but with depth at zero nothing moves yet.',
        setup: moving({}),
        stage: 'lfo',
        task: {
          text: 'Turn Depth up above 30%, then hold a key.',
          control: 'depth',
          done: ({ lfo }) => lfo.depth > 0.3,
        },
        result: 'The pitch now rises and falls five times a second. Singers and violinists do the same thing by hand, and it’s called vibrato.',
      },
      {
        title: 'Point it at the filter',
        text: 'The LFO can move other things too. If it moves the filter’s cutoff, you get the sweep from the filter lesson without touching anything.',
        setup: moving({ rate: 2, depth: 0.6 }, { cutoff: 700, resonance: 10 }),
        stage: 'lfo',
        alsoShow: 'filter',
        task: {
          text: 'Switch the target to Filter, then hold a key and watch the filter curve.',
          control: 'lfoTarget',
          done: ({ lfo }) => lfo.target === 'filter',
        },
        result: 'The whole curve swings left and right, and the sound opens and closes with it. This is the famous wobble.',
      },
      {
        title: 'Slow drifts, fast shakes',
        text: 'Rate sets how quickly the LFO moves. The same wobble feels completely different at another speed.',
        setup: moving({ rate: 6, depth: 0.6, target: 'filter' }, { cutoff: 700, resonance: 6 }),
        stage: 'lfo',
        alsoShow: 'filter',
        task: {
          text: 'Turn Rate down below 0.5 Hz, then hold a key for a few seconds.',
          control: 'rate',
          done: ({ lfo }) => lfo.rate < 0.5,
        },
        result: 'Now it takes seconds to open and close. Movement this slow doesn’t sound like an effect. It just stops a long note feeling frozen.',
      },
      {
        title: 'Tremolo is not vibrato',
        text: 'People often mix these two up. Vibrato moves the pitch, as you heard in the first step. Tremolo moves the volume.',
        setup: moving({ rate: 6, depth: 0.6 }),
        stage: 'lfo',
        example: {
          label: 'Compare the two',
          steps: [{ lfo: { target: 'pitch', depth: 0.6 } }, { lfo: { target: 'volume', depth: 0.6 } }],
          hold: 1.6,
          restore: true,
        },
        task: {
          text: 'Switch the target to Volume, then hold a key.',
          control: 'lfoTarget',
          done: ({ lfo }) => lfo.target === 'volume',
        },
        result: 'The note stays on pitch and pulses instead. You’ll hear tremolo on old electric pianos and surf guitars.',
      },
      {
        title: 'Less is often more',
        text: 'This vibrato is at full depth, which sounds more like a siren than a singer.',
        setup: moving({ rate: 5.5, depth: 1 }),
        stage: 'lfo',
        task: {
          text: 'Turn Depth down below 25%, but not to zero, then hold a key.',
          control: 'depth',
          done: ({ lfo }) => lfo.depth > 0.005 && lfo.depth < 0.245,
        },
        result: 'You may barely notice it, but the note sounds warmer and less like a machine. Try 0% and listen to what goes missing.',
      },
    ],
  },
  bass: {
    title: 'Build a bass from scratch',
    summary: 'Put it all together. You’ll hear what the sound needs, and choose the controls yourself.',
    keepsSound: true,
    steps: [
      {
        title: 'Start low',
        text: 'This time you’ll get a goal instead of a control, and hints if you want them. You’re starting from a plain sine wave in the middle of the keyboard. A bass belongs much further down.',
        setup: { ...SAW, oscillator: PLAIN.oscillator, envelope: { attack: 0.25, decay: 0.3, sustain: 1, release: 1.2 } },
        stage: 'oscillator',
        task: {
          text: 'Drop the sound by two octaves, then hold a key.',
          done: ({ oscillator }) => oscillator.octave === -2,
          hint: { text: 'Octave, in the oscillator, goes down as far as -2.', control: 'octave' },
        },
        result: 'Now it’s in bass territory. If you’re on a phone or laptop, you may hardly hear it, because small speakers can’t move enough air for a low sine. You’ll fix that next.',
      },
      {
        title: 'Give it something to hear',
        text: 'A sine has only one harmonic, and it’s too low for small speakers. A wave with lots of strong harmonics can be heard on anything.',
        setup: { ...SAW, oscillator: { waveform: 'sine', octave: -2, fineTune: 0 }, envelope: { attack: 0.25, decay: 0.3, sustain: 1, release: 1.2 } },
        stage: 'oscillator',
        task: {
          text: 'Pick a wave that’s rich in harmonics, then hold a key.',
          done: isRich,
          hint: { text: 'Look at the waveforms. Saw has every harmonic, and Square has strong ones with gaps between.', control: 'waveform' },
        },
        result: 'There it is. You’ve probably noticed it’s now too buzzy, but it’s easier to take harmonics away than to add them.',
      },
      {
        title: 'Take off the buzz',
        text: 'A bass should be felt more than heard. All that brightness gets in the way of whatever else is playing.',
        setup: bass(2),
        stage: 'filter',
        task: {
          text: 'Make it much darker, then hold a key.',
          done: isDark,
          hint: { text: 'Keep the filter on Low and bring Cutoff below 1 kHz.', control: 'cutoff' },
        },
        result: 'Warm and heavy, with just enough harmonics left to hear on small speakers.',
      },
      {
        title: 'Tighten it up',
        text: 'Play a few quick notes. They’re slow to start and they smear into each other, so a bass line would turn to mud.',
        setup: bass(3),
        stage: 'amplifier',
        task: {
          text: 'Make notes start at once and stop soon after you let go.',
          done: isTight,
          hint: { text: 'It takes two controls. Bring Attack below 30 ms and Release below 250 ms.', control: 'attack' },
        },
        result: 'Now every note has a clear beginning and end. That’s what lets a bass drive a rhythm.',
      },
      {
        title: 'Add some punch',
        text: 'Each note stays equally loud from start to finish, so nothing marks the beat.',
        setup: bass(4),
        stage: 'amplifier',
        task: {
          text: 'Make the start of each note louder than the rest, without letting the note die away.',
          done: isPunchy,
          hint: { text: 'Bring Sustain down to somewhere between 10% and 75%, and keep Decay under 600 ms.', control: 'sustain' },
        },
        result: 'The loud start hits, then gets out of the way. That’s a proper bass.',
      },
      {
        title: 'Make it yours',
        text: 'The recipe ends here. You could add resonance for some growl, point the LFO at the filter for a wobble, or change something you’ve already set.',
        setup: bass(5),
        stage: 'filter',
        task: {
          text: 'Change anything you like, then play it.',
          done: changed,
          hint: { text: 'Try Resonance at about 12 dB.', control: 'resonance' },
        },
        result: 'You’ve built a bass from a bare sine wave, and you know why every part of it is there. It will stay on the synth when you finish, so you can play it, change it or share it.',
      },
    ],
  },
  pair: {
    title: 'Why do two oscillators sound bigger?',
    summary: 'Advanced. How two waves that don’t quite agree make one note sound like many.',
    steps: [
      {
        title: 'One wave never changes',
        text: 'This is a single saw wave. Every cycle is exactly like the one before, so a held note stands completely still. There’s a second oscillator waiting, slightly out of tune, but its level is at zero.',
        setup: pair({ level: 0, fineTune: 12 }),
        stage: 'second',
        task: {
          text: 'Turn the second oscillator’s Level up to 70% or more, then hold a key.',
          control: 'level',
          done: ({ second }) => second.level >= 0.695,
        },
        result: 'It’s fuller, and it moves. Watch the screen: there are now two sharp edges in each cycle, and one slides slowly past the other.',
      },
      {
        title: 'Being in tune isn’t enough',
        text: 'Now both oscillators play exactly the same pitch. They stay in step, so they add up to the same wave again, only taller. It’s louder, but it isn’t bigger.',
        setup: pair({ fineTune: 0 }),
        stage: 'second',
        task: {
          text: 'Move Detune to about 10 cents, up or down, then hold a key for a few seconds.',
          control: 'detune',
          done: ({ second }) => Math.abs(second.fineTune) >= 4.5 && Math.abs(second.fineTune) <= 15.5,
        },
        result: 'The waves drift apart and come back together, over and over. Each time they line up the sound swells, and each time they part it thins out. That slow swelling is called beating.',
      },
      {
        title: 'A little goes a long way',
        text: 'The further apart the two pitches are, the faster they drift in and out of step.',
        setup: pair({ fineTune: 8 }),
        stage: 'second',
        task: {
          text: 'Push Detune past 35 cents, up or down, then hold a key.',
          control: 'detune',
          done: ({ second }) => Math.abs(second.fineTune) > 35,
        },
        result: 'The gentle shimmer has turned into a sour wobble, like a piano that needs tuning. Violins in an orchestra are always a few cents apart, but never this far.',
      },
      {
        title: 'Put one underneath',
        text: 'The second oscillator doesn’t have to play the same note. A whole octave apart, the two still blend.',
        setup: pair({ fineTune: 6 }),
        stage: 'second',
        task: {
          text: 'Set the second oscillator’s Octave to -1, then hold a key.',
          control: 'octave2',
          done: ({ second }) => second.octave === -1,
        },
        result: 'You’re playing two notes with one key, but you hear one big one. That’s because every harmonic of the higher note is also in the lower one, so your ear puts them together.',
      },
      {
        title: 'Mix two characters',
        text: 'So far both have been saw waves. Different waves bring different harmonics to the mix.',
        setup: pair({ octave: -1, fineTune: 6 }),
        stage: 'second',
        task: {
          text: 'Set the second oscillator to Square, then hold a key.',
          control: 'waveform2',
          done: ({ second }) => second.waveform === 'square',
        },
        result: 'It’s hollow underneath and bright on top, which neither wave could do alone. Lots of classic synth sounds are just two waves, a little detune and a filter.',
      },
    ],
  },
  pluck: {
    title: 'Make a plucky bass',
    summary: 'Advanced. Use the filter envelope to give every note a snap, then keep the sound.',
    keepsSound: true,
    steps: [
      {
        title: 'A filter that moves by itself',
        text: 'This bass is dark, and it stays the same for as long as you hold it. The filter envelope can open the filter at the start of each note and close it again. Its amount is at zero, so it does nothing yet.',
        setup: plucky(0),
        stage: 'filter',
        alsoShow: 'filter',
        task: {
          text: 'Turn Amount up to +40% or more, then hold a key.',
          control: 'amount',
          done: isSweeping,
        },
        result: 'Each note now starts bright and turns dark. On the filter curve, the slope jumps to the right and slides back. You get all of that from one key press, every time.',
      },
      {
        title: 'From “wow” to “bap”',
        text: 'This time the filter takes over a second to close, so you hear a slow “wow”. The filter envelope’s decay sets how long that takes.',
        setup: plucky(1),
        stage: 'filter',
        alsoShow: 'filter',
        task: {
          text: 'Bring the filter envelope’s Decay down to 250 ms or less, then play a few notes.',
          control: 'decay2',
          done: isSnappy,
        },
        result: 'It’s too quick to hear as a sweep now. Your ear takes it as a snap at the front of the note, like a finger leaving a string.',
      },
      {
        title: 'Make it rubbery',
        text: 'The cutoff now sweeps through the harmonics on every note. Resonance makes it pick each one out on the way past.',
        setup: plucky(2),
        stage: 'filter',
        task: {
          text: 'Turn Resonance up to 10 dB or more, then play a few notes.',
          control: 'resonance',
          done: isRubbery,
        },
        result: 'That’s the squelch in a lot of dance music. It’s only a peak in the filter, moving very fast.',
      },
      {
        title: 'Let the note fade too',
        text: 'After the snap, the note hums on for as long as you hold it. A plucked string wouldn’t. This part belongs to the amplifier, which has its own envelope.',
        setup: plucky(3),
        stage: 'amplifier',
        task: {
          text: 'Bring the amplifier’s Sustain down to 20% or less, then hold a key.',
          control: 'sustain',
          done: isPlucked,
        },
        result: 'Now it’s a pluck. When a real string fades, its high harmonics die away first. Two envelopes copy that: the filter closes quickly and the amplifier follows more slowly.',
      },
      {
        title: 'Add some weight',
        text: 'The second oscillator is set an octave lower, but it’s silent for now.',
        setup: plucky(4),
        stage: 'second',
        task: {
          text: 'Turn the second oscillator’s Level up to 50% or more, then play a few notes.',
          control: 'level',
          done: isThick,
        },
        result: 'There’s more body, and the snap is still there. Both oscillators go through the same filter, so one envelope shapes them together. If it sounds much the same, try headphones: this low, small speakers miss a lot.',
      },
      {
        title: 'Make it yours',
        text: 'That’s a complete bass. Try a higher cutoff for more bite, a square wave for a hollow sound, or a little noise for grit.',
        setup: plucky(5),
        stage: 'filter',
        task: {
          text: 'Change anything you like, then play it.',
          done: changed,
          hint: { text: 'Try Cutoff at about 600 Hz.', control: 'cutoff' },
        },
        result: 'It will stay on the synth when you finish, so you can play it, change it or share it. You now know every control here well enough to build sounds of your own.',
      },
    ],
  },
} satisfies Record<string, Lesson>

export type LessonId = keyof typeof LESSONS
export const LESSON_IDS = Object.keys(LESSONS) as LessonId[]
