import { useId, type ReactNode } from 'react'
import { Explained } from './Guide'
import type { Topic } from './guide'
import { toPosition, toValue, type Range } from './range'

interface SliderProps {
  label: string
  topic: Topic
  range: Range
  value: number
  onChange(value: number): void
}

export function Slider({ label, topic, range, value, onChange }: SliderProps) {
  const id = useId()
  return (
    <Explained topic={topic}>
      <div className="slider">
        <label htmlFor={id}>{label}</label>
        {/* Hidden from screen readers, which get the same value from the slider. */}
        <span className="value" aria-hidden="true">
          {range.format(value)}
        </span>
        <input
          id={id}
          type="range"
          min={0}
          max={range.steps}
          value={toPosition(range, value)}
          aria-valuetext={range.format(value)}
          onChange={(e) => onChange(toValue(range, e.target.valueAsNumber))}
        />
      </div>
    </Explained>
  )
}

interface ChoiceProps<T extends string> {
  label: string
  options: Record<T, ReactNode>
  value: T | undefined
  onChange(value: T): void
}

export function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {(Object.entries(options) as [T, ReactNode][]).map(([option, content]) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>
          {content}
        </button>
      ))}
    </div>
  )
}

interface PanelProps {
  title: string
  /** Whether this is the panel to show on phones. */
  current: boolean
  className?: string
  bypass?: { on: boolean; topic: Topic; toggle(): void }
  children: ReactNode
}

export function Panel({ title, current, className = '', bypass, children }: PanelProps) {
  const id = useId()
  return (
    <section className={`panel ${className} ${bypass?.on ? 'bypassed' : ''} ${current ? 'current' : ''}`} aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        {bypass && (
          <Explained topic={bypass.topic}>
            <button type="button" className="bypass" aria-label={`Bypass ${title}`} aria-pressed={bypass.on} onClick={bypass.toggle}>
              Bypass
            </button>
          </Explained>
        )}
      </header>
      {children}
    </section>
  )
}
