import { useEffect, useState } from 'react'
import { linkTo } from './link'
import type { Patch } from './patch'

/** Copies a link to this sound, or opens the share sheet on phones and tablets. */
export function Share({ patch }: { patch: Patch }) {
  const [copied, setCopied] = useState(false)
  /** Shown for copying by hand when the browser won't let us do it. */
  const [link, setLink] = useState<string>()

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  const share = async () => {
    const url = linkTo(patch)
    setLink(undefined)
    if ('share' in navigator && matchMedia('(pointer: coarse)').matches) {
      try {
        return await navigator.share({ title: 'A sound made with Patch', url })
      } catch (error) {
        // Closing the share sheet is a choice, not a failure.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setLink(url)
    }
  }

  return (
    <>
      <button type="button" className="share" onClick={share}>
        {copied ? 'Copied' : 'Share'}
      </button>
      <span role="status" className="spoken">
        {copied && 'Link to this sound copied'}
      </span>
      {link && (
        <label className="link">
          Copy this link
          <input readOnly autoFocus value={link} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
