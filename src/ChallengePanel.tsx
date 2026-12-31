import { CHALLENGE_IDS } from './challenges'
import { TaskPanel, useFocusOnOpen } from './TaskPanel'
import type { CurrentChallenge, Side } from './useChallenge'

const SIDES: Record<Side, string> = { mystery: 'Mystery sound', yours: 'Your sound' }

/** What to say about a check, given the one before it. */
function verdict(score: number, last: number | undefined) {
  if (score >= 85) return 'Very close. Only a small difference is left.'
  if (last === undefined) return 'Listen to both again, then change what stands out most.'
  if (score > last) return 'That’s closer than last time.'
  if (score < last) return `That’s further away than last time, when it was ${last}%.`
  return 'That’s the same as last time.'
}

interface Props {
  current: CurrentChallenge
  /** On phones, whether the text is folded away to show the controls. */
  folded: boolean
  setFolded(folded: boolean): void
  /** Goes to the next challenge, or back to the list after the last one. */
  onNext(): void
  onLeave(): void
}

export function ChallengePanel({ current, folded, setFolded, onNext, onLeave }: Props) {
  const heading = useFocusOnOpen()
  const { challenge, number, scores, hint, outcome, sounding } = current
  const score = scores.at(-1)
  return (
    <TaskPanel
      className="challenge"
      name="Match the sound"
      place={`Challenge ${number} of ${CHALLENGE_IDS.length}`}
      position={number}
      leaveLabel="Leave challenge"
      folded={folded}
      setFolded={setFolded}
      onLeave={onLeave}
    >
      <div className="reading">
        <h2 id="lesson-title" ref={heading} tabIndex={-1}>
          {challenge.title}
        </h2>
        <p>{challenge.text}</p>
      </div>
      <div className="compare">
        {(Object.keys(SIDES) as Side[]).map((side) => (
          <button key={side} type="button" className={sounding === side ? 'sounding' : ''} onClick={() => current.play(side)}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d={sounding === side ? 'M2 2h8v8H2z' : 'M2 1v10l9-5z'} />
            </svg>
            {SIDES[side]}
          </button>
        ))}
      </div>
      <div className="task">
        <div aria-live="polite">
          {outcome ? (
            <p>
              <strong>{outcome === 'matched' ? 'It’s a match!' : 'Here’s the answer.'}</strong> {challenge.result}
            </p>
          ) : score === undefined ? (
            <p className="prompt">
              <strong>Your turn.</strong> Compare the two sounds, and change the controls until yours is the same.
            </p>
          ) : (
            <p>
              <strong>{score}% alike.</strong> {verdict(score, scores.at(-2))}
              <span className="meter" style={{ '--score': `${score}%` } as React.CSSProperties} />
            </p>
          )}
          {hint && <p className="hint">{hint.text}</p>}
        </div>
        <div className="actions">
          {outcome ? (
            <>
              <button type="button" className="try" onClick={onNext}>
                {current.next ? 'Next' : 'Finish'}
              </button>
              {outcome === 'shown' && (
                <button type="button" onClick={current.retry}>
                  Try again
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="try" onClick={current.check}>
                Check
              </button>
              <button type="button" onClick={current.askHint}>
                Hint
              </button>
              <button type="button" onClick={current.showAnswer}>
                Show me
              </button>
            </>
          )}
        </div>
      </div>
    </TaskPanel>
  )
}
