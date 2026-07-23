'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'

// Returns to wherever the user actually came from (search results, a filtered
// table, a neighbourhood group, ...) instead of a hard-coded destination. Falls
// back to a sensible page when the view was opened directly.
export default function BackLink({
  fallbackHref,
  fallbackLabel,
  className = 'px-3 py-2 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-secondary/40 transition-colors text-sm',
}: {
  fallbackHref: string
  fallbackLabel: string
  className?: string
}) {
  const router = useRouter()
  const [canGoBack, setCanGoBack] = React.useState(false)

  React.useEffect(() => {
    // Only offer a real "back" when there is same-origin history to return to.
    try {
      const sameOrigin = !!document.referrer && new URL(document.referrer).origin === window.location.origin
      setCanGoBack(sameOrigin || window.history.length > 1)
    } catch {
      setCanGoBack(window.history.length > 1)
    }
  }, [])

  if (!canGoBack) {
    return (
      <a href={fallbackHref} className={className}>
        {fallbackLabel}
      </a>
    )
  }
  return (
    <button type="button" onClick={() => router.back()} className={className}>
      ← Back
    </button>
  )
}
