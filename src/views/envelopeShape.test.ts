import { describe, expect, it } from 'vitest'
import { DEFAULT_PATCH } from '../patch'
import { drag, handles, type Handle } from './envelopeShape'

const envelope = DEFAULT_PATCH.envelope

describe('envelope graph', () => {
  it.each(['attack', 'decay', 'release'] as Handle[])('leaves %s alone when dragged nowhere', (handle) => {
    const { x, y } = handles(envelope)[handle]
    const next = { ...envelope, ...drag(handle, x, y, envelope) }
    expect(handles(next)[handle].x).toBeCloseTo(x, 5)
    expect(handles(next)[handle].y).toBeCloseTo(y, 5)
  })

  it('stays in range however far you drag', () => {
    expect(drag('attack', -999, 0, envelope).attack).toBeCloseTo(0.005)
    expect(drag('release', 999, 0, envelope).release).toBeCloseTo(3)
    expect(drag('decay', 999, -999, envelope)).toMatchObject({ sustain: 1 })
    expect(drag('decay', 0, 999, envelope)).toMatchObject({ sustain: 0 })
  })
})
