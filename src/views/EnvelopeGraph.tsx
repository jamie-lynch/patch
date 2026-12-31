import { useRef, type PointerEvent } from 'react'
import type { Readings } from '../audio/engine'
import type { EnvelopeProgress } from '../envelope'
import type { Patch } from '../patch'
import { drag, handles, HEIGHT, outline, position, type Handle } from './envelopeShape'
import { Screen, useLive, type ViewProps } from './Screen'

interface Props extends ViewProps {
  caption: string
  label: string
  envelope: Patch['envelope']
  /** Finds how far the latest note has got through this envelope. */
  progress(live: NonNullable<Readings['live']>): EnvelopeProgress | undefined
  /** Whether to leave the handles out, because the envelope isn't in use. */
  fixed?: boolean
  onGrab(handle: Handle): void
  onChange(change: Partial<Patch['envelope']>): void
}

/** The handles are a shortcut for mouse and touch. The sliders do the same job for everyone else. */
export function EnvelopeGraph({ caption, label, envelope, progress, fixed, onGrab, onChange, ...props }: Props) {
  const dot = useRef<SVGCircleElement>(null)
  /** How far from the handle's centre it was grabbed, so it doesn't jump. */
  const grab = useRef({ x: 0, y: 0 })

  useLive(props, ({ live }) => {
    if (!dot.current) return
    const now = live && progress(live)
    dot.current.style.display = now ? '' : 'none'
    if (!now) return
    const { x, y } = position(envelope, now)
    dot.current.setAttribute('cx', x.toFixed(1))
    dot.current.setAttribute('cy', y.toFixed(1))
  })

  const pointer = (event: PointerEvent<SVGGElement>) => {
    const toScreen = event.currentTarget.ownerSVGElement!.getScreenCTM()!
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(toScreen.inverse())
  }

  const shape = outline(envelope)
  return (
    <Screen caption={caption} label={label} height={HEIGHT}>
      <path className="fill" d={`${shape}Z`} />
      <path d={shape} />
      {!fixed && (Object.entries(handles(envelope)) as [Handle, { x: number; y: number }][]).map(([handle, { x, y }]) => (
        <g
          key={handle}
          className="handle"
          data-handle={handle}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            onGrab(handle)
            const at = pointer(event)
            grab.current = { x: at.x - x, y: at.y - y }
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
            const at = pointer(event)
            onChange(drag(handle, at.x - grab.current.x, at.y - grab.current.y, envelope))
          }}
        >
          <circle cx={x} cy={y} r="17" />
          <circle cx={x} cy={y} r="5.5" />
        </g>
      ))}
      <circle className="now" ref={dot} r="5" />
    </Screen>
  )
}
