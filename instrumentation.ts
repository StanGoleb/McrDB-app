// Open the databases and compute the landing-page counts before the server
// takes traffic.
//
// better-sqlite3 is synchronous, so whatever the first request has to wait for
// — reading proteins.sqlite into memory, the handful of counts behind the
// landing page — every other request arriving meanwhile waits for too. Doing it
// here moves that cost into startup, where a probe keeps traffic away until it
// is done, and makes the time it takes visible in the log on every start.
export async function register() {
  // The hook also runs in the edge runtime, which has neither the databases nor
  // better-sqlite3.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  const started = Date.now()
  try {
    const { getOverview } = await import('@/lib/server/overview')
    getOverview()
    console.log(`[warmup] databases open, overview ready in ${Date.now() - started} ms`)
  } catch (err) {
    // A failed warm-up must not stop the server. Everything here is done on
    // first use instead, which is the behaviour this replaces.
    console.error('[warmup] failed', err)
  }
}
