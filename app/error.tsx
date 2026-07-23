'use client'

import { useEffect } from 'react'

// Route-level error boundary. Replaces a blank white screen with the actual
// error text (and keeps the surrounding layout / nav) whenever a page crashes
// while rendering on the client.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Route error boundary caught:', error)
  }, [error])

  return (
    <main className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
      <h1 className="text-2xl font-bold text-rose-600 dark:text-rose-400">Ta strona się nie wyrenderowała</h1>
      <p className="text-muted-foreground">Poniżej dokładny błąd, który ją zablokował:</p>
      <pre className="text-left text-sm bg-card border border-rose-500/30 rounded p-3 overflow-x-auto whitespace-pre-wrap">
        {error?.message || String(error)}
        {error?.digest ? `\n\ndigest: ${error.digest}` : ''}
      </pre>
      <button onClick={() => reset()} className="px-4 py-2 rounded bg-primary text-primary-foreground hover:opacity-90">
        Spróbuj ponownie
      </button>
    </main>
  )
}
