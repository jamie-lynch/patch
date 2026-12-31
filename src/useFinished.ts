import { useState } from 'react'

/** Which lessons or challenges are finished. It's kept in this browser only, and it's a nicety, so failing to save is fine. */
export function useFinished<T extends string>(store: string, ids: readonly T[]) {
  const [finished, setFinished] = useState<T[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(store) ?? '[]')
      return Array.isArray(saved) ? ids.filter((id) => saved.includes(id)) : []
    } catch {
      return []
    }
  })
  const finish = (id: T) => {
    if (finished.includes(id)) return
    const all = [...finished, id]
    setFinished(all)
    try {
      localStorage.setItem(store, JSON.stringify(all))
    } catch {
      // Private browsing or full storage: they just won't see the tick next time.
    }
  }
  return [finished, finish] as const
}
