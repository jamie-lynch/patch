# Patch

A synthesiser that shows you how it works. It runs in the browser, with nothing to install.

**Try it: [patch.jamielynch.co.uk](https://patch.jamielynch.co.uk)**

![The synthesiser playing the Wobble preset, with a live screen at each stage from oscillator to output](docs/screenshot.png)

Play it with the on-screen keys, or the `A` to `;` rows of your keyboard. `Z` and `X` change octave.

## Development

Needs Node 22 or later.

```sh
npm install
npm run dev     # start the app
npm run lint
npm test        # logic tests
npm run e2e     # browser and audio tests (first run: npx playwright install)
                # one engine only: npm run e2e -- --project='chromium-*'
npm run build   # type check and build into dist/
```

## How it fits together

- `src/patch.ts`: the patch, one object holding every setting
- `src/range.ts`: the limits, slider curve and display format of each setting
- `src/presets.ts`: the built-in sounds
- `src/lessons.ts`: the lessons. Each step has a starting sound, a task and a check that it's done
- `src/challenges.ts`: the match-the-sound challenges. `src/compare.ts` scores them and works out hints
- `src/guide.ts`: the explanation and example for every control and preset
- `src/link.ts`: turns a patch into a shareable link and back
- `src/audio/`: plain TypeScript on the Web Audio API, with no React
  - `voice.ts`: one note (oscillator, filter, amplifier)
  - `curve.ts`: the envelope that shapes a note's volume or filter
  - `synth.ts`: what all notes share (LFO, tremolo, volume)
  - `engine.ts`: which notes are playing, and getting the browser to allow sound
- `src/views/`: the screens. The oscillator and filter screens are worked out from the patch in
  `maths.ts`, and tests check them against the real audio. The output screens show the actual sound
- `src/useSynth.ts`: connects the engine to React and the computer keyboard
- `src/App.tsx`, `src/Piano.tsx`: the interface, which only edits the patch and starts and stops notes

## Deployment

Every push to `main` runs the checks, then publishes to GitHub Pages.

## Roadmap

1. **One good note:** a single oscillator (done)
2. **Full engine:** filter, envelope and LFO (done)
3. **Make it visible:** a live view at every stage of the signal path (done)
4. **Make it teach:** explanations, examples, bypass and presets (done)
5. **Polish:** phone layout, accessibility and browser testing (done)
6. **Version 2**
   - Shareable links (done)
   - Lessons (done)
   - Match-the-sound challenges (done)
   - A richer engine, behind an Advanced switch: second oscillator, noise, pulse width and a
     filter envelope (done)

## Licence

[MIT](LICENSE)
