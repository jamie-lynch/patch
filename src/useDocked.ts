import { useState } from 'react'

const STORE = 'patch-docked'

/** Whether the piano stays in view as you scroll. On unless you've turned it off in this browser. */
export function useDocked() {
  const [docked, setDocked] = useState(() => {
    try {
      return localStorage.getItem(STORE) !== 'no'
    } catch {
      return true
    }
  })
  const save = (next: boolean) => {
    setDocked(next)
    try {
      localStorage.setItem(STORE, next ? 'yes' : 'no')
    } catch {
      // It'll be back to normal next time, which is fine.
    }
  }
  return [docked, save] as const
}
