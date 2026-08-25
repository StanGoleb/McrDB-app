'use client'

// Last-resort boundary: catches errors thrown in the root layout itself.
// Must render its own <html>/<body> because it replaces the whole document.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 720, margin: '0 auto', padding: '2rem' }}>
        <h1 style={{ color: '#e11d48', marginBottom: '0.5rem' }}>Critical application error</h1>
        <p style={{ color: '#666' }}>The application could not render. The exact error:</p>
        <pre style={{ whiteSpace: 'pre-wrap', overflowX: 'auto', background: 'rgba(127,127,127,.12)', padding: '1rem', borderRadius: 8 }}>
          {error?.message || String(error)}
          {error?.digest ? `\n\ndigest: ${error.digest}` : ''}
        </pre>
        <button onClick={() => reset()} style={{ marginTop: '1rem', padding: '0.6rem 1rem', borderRadius: 6, cursor: 'pointer' }}>
          Reload
        </button>
      </body>
    </html>
  )
}
