import { useCallback, useEffect, useRef, useState } from 'react'
import type { SynthEngine } from './audio/engine'
import { CHALLENGE_IDS, CHALLENGES, soundsOf, type Challenge, type ChallengeId } from './challenges'
import { differences, likeness } from './compare'
import type { Stage, Topic } from './guide'
import type { Patch } from './patch'
import { useFinished } from './useFinished'

/** Which of the two sounds is playing. */
export type Side = 'mystery' | 'yours'

interface Progress {
  id: ChallengeId
  target: Patch
  /** The player's own sound, to give back afterwards. */
  before: Patch
  /** The result of each check so far. */
  scores: number[]
  hint?: { text: string; topic: Topic; exact: boolean }
  outcome?: 'matched' | 'shown'
}

interface Options {
  engine: SynthEngine
  patch: Patch
  setPatch(patch: Patch): void
  setStage(stage: Stage): void
  /** The key both sounds are played on. */
  note: number
  /** Whether the player is holding a key. */
  playing: boolean
}

const WHERE: Record<Stage, string> = {
  oscillator: 'The biggest difference is in the oscillator. Compare the pitch and character of the two sounds.',
  second: '',
  filter: 'The biggest difference is in the filter. Compare how bright the two sounds are.',
  amplifier: 'The biggest difference is in the amplifier. Compare how the notes begin, hold and end.',
  lfo: 'The biggest difference is in the LFO. Listen for movement: what changes, how fast and how far?',
  output: '',
}

export function useChallenge({ engine, patch, setPatch, setStage, note, playing }: Options) {
  const [progress, setProgress] = useState<Progress | null>(null)
  const [finished, finish] = useFinished('patch-challenges', CHALLENGE_IDS)
  const [sounding, setSounding] = useState<{ side: Side; note: number } | null>(null)
  const silence = useRef<(() => void) | null>(null)

  const quiet = useCallback(() => {
    silence.current?.()
    silence.current = null
    setSounding(null)
  }, [])
  useEffect(() => quiet, [quiet])
  useEffect(() => {
    // Your own playing takes over, so you never hear the two on top of each other.
    if (playing) quiet()
  }, [playing, quiet])

  const start = (id: ChallengeId, before = patch) => {
    quiet()
    const challenge: Challenge = CHALLENGES[id]
    const sounds = soundsOf(challenge, patch)
    setPatch(sounds.start)
    setStage(challenge.stage ?? 'oscillator')
    setProgress({ id, target: sounds.target, before, scores: [] })
  }
  /** Ends the challenge. The player gets their own sound back, unless something else replaced it. */
  const leave = (restore = true) => {
    quiet()
    if (progress && restore) setPatch({ ...progress.before, volume: patch.volume })
    setProgress(null)
  }

  const challenge: Challenge | undefined = progress ? CHALLENGES[progress.id] : undefined
  const following = progress && CHALLENGE_IDS[CHALLENGE_IDS.indexOf(progress.id) + 1]

  return {
    finished,
    start,
    leave,
    sounding,
    current: progress && challenge && {
      id: progress.id,
      challenge,
      number: CHALLENGE_IDS.indexOf(progress.id) + 1,
      scores: progress.scores,
      hint: progress.hint,
      outcome: progress.outcome,
      sounding: sounding?.side,
      play(side: Side) {
        const again = sounding?.side === side
        quiet()
        // Pressing the one that's playing stops it.
        if (again) return
        const sound = side === 'mystery' ? { ...progress.target, volume: patch.volume } : patch
        silence.current = engine.audition(sound, note, challenge.hold, () => {
          silence.current = null
          setSounding(null)
        })
        setSounding({ side, note })
      },
      check() {
        const score = likeness(patch, progress.target)
        const matched = score === 100
        if (matched) finish(progress.id)
        setProgress({ ...progress, scores: [...progress.scores, score], hint: undefined, outcome: matched ? 'matched' : undefined })
      },
      /** First says which panel to look at. Asking again gives away the control. */
      askHint() {
        const [biggest] = differences(patch, progress.target)
        if (!biggest) return setProgress({ ...progress, hint: { text: 'It sounds right to me. Press Check.', topic: 'start', exact: false } })
        const { topic, stage, advice } = biggest
        const exact = progress.hint?.topic === topic
        if (exact) setStage(stage)
        setProgress({ ...progress, hint: { topic, exact, text: exact ? advice : WHERE[stage] } })
      },
      showAnswer() {
        quiet()
        setPatch({ ...progress.target, volume: patch.volume })
        setProgress({ ...progress, hint: undefined, outcome: 'shown' })
      },
      retry: () => start(progress.id, progress.before),
      next: following && (() => start(following, progress.before)),
    },
  }
}

export type CurrentChallenge = NonNullable<ReturnType<typeof useChallenge>['current']>
