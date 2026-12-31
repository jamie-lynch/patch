import { useRef, type PointerEvent } from 'react'
import { audible, type Patch } from '../patch'
import { drag, handles, HEIGHT, outline, position, type Handle } from './envelopeShape'
import { Screen, useLive, WIDTH, type ViewProps } from './Screen'

interface Props extends ViewProps {
  onGrab(handle: Handle): void
  onChange(change: Partial<Patch['envelope']>): void
}

/** The handles are a shortcut for mouse and touch. The sliders do the same job for everyone else. */
export function EnvelopeGraph({ onGrab, onChange, ...props }: Props) {
  const { envelope } = audible(props.patch)
  const bypassed = props.patch.bypass.amplifier
  const dot = useRef<SVGCircleElement>(null)
  /** How far from the handle's centre it was grabbed, so it doesn't jump. */
  const grab = useRef({ x: 0, y: 0 })

  useLive(props, ({ live }) => {
    if (!dot.current) return
    dot.current.style.display = live?.envelope ? '' : 'none'
    if (!live?.envelope) return
    const { x, y } = position(envelope, live.envelope)
    dot.current.setAttribute('cx', x.toFixed(1))
    dot.current.setAttribute('cy', y.toFixed(1))
  })

  const pointer = (event: PointerEvent<SVGGElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const scale = WIDTH / box.width
    return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale }
  }

  const shape = outline(envelope)
  return (
    <Screen caption="Volume over the life of a note" label="Volume envelope" height={HEIGHT}>
      <path className="fill" d={`${shape}Z`} />
      <path d={shape} />
      {!bypassed && (Object.entries(handles(envelope)) as [Handle, { x: number; y: number }][]).map(([handle, { x, y }]) => (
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
