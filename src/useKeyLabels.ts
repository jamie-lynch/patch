import { useEffect, useState } from 'react'
import { qwertyLabel } from './notes'

interface KeyboardApi {
  getLayoutMap(): Promise<ReadonlyMap<string, string>>
}

/** Labels keys with the user's own layout where the browser can tell us, else QWERTY. */
export function useKeyLabels() {
  const [layout, setLayout] = useState<ReadonlyMap<string, string>>()
  useEffect(() => {
    const { keyboard } = navigator as { keyboard?: KeyboardApi }
    keyboard?.getLayoutMap?.().then(setLayout, () => {})
  }, [])
  return (code: string) => layout?.get(code)?.toUpperCase() ?? qwertyLabel(code)
}
