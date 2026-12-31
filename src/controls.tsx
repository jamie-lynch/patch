import { useId, type ReactNode } from 'react'
import { toPosition, toValue, type Range } from './range'

interface SliderProps {
  label: string
  range: Range
  value: number
  onChange(value: number): void
}

export function Slider({ label, range, value, onChange }: SliderProps) {
  const id = useId()
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{range.format(value)}</output>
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
  )
}

interface ChoiceProps<T extends string> {
  label: string
  options: Record<T, ReactNode>
  value: T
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

export function Panel({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={`panel ${className}`} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}
