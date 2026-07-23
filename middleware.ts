import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Guard /api/* so the endpoints serve the application's own pages, not external
// programmatic traffic. Every page issues its requests from a browser on the
// same origin, so a request is accepted when it carries same-origin fetch
// metadata (Sec-Fetch-Site) or a matching Origin / Referer host, and rejected
// otherwise. This keeps the compute-heavy and bulk endpoints (query, export,
// sequence search, co-occurrence, map) from being scraped or hammered from
// outside, in line with the "download button only" policy, while adding no
// friction for real users.
//
// This is a proportionate barrier, not a hard security boundary: fetch metadata
// can be forged by a determined client. It stops casual scraping and cross-site
// embedding without requiring any per-user credential. An optional shared key
// (API_KEYS) still lets trusted maintainer scripts through.

// API_GUARD=0 disables the guard entirely (local debugging only).
const GUARD_OFF = process.env.API_GUARD === '0'

const KEYS = (process.env.API_KEYS || process.env.API_KEY || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

function hostOf(value: string | null): string | null {
  if (!value) return null
  try {
    return new URL(value).host
  } catch {
    return null
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Only /api/* is guarded; pages, static assets and _next are untouched.
  if (!pathname.startsWith('/api/')) return NextResponse.next()
  if (GUARD_OFF) return NextResponse.next()

  // Clinker comparison figures are static, self-contained HTML meant to be opened
  // and shared directly (new tab / pasted URL), so they are exempt from the
  // same-origin guard.
  if (pathname.startsWith('/api/clinker/')) return NextResponse.next()

  // Trusted-key bypass for the maintainer's own scripts.
  const key = req.headers.get('x-api-key') || ''
  if (key && KEYS.includes(key)) return NextResponse.next()

  // Same-origin fetch metadata: sent by all current browsers on in-page fetches
  // and on same-origin link navigations (e.g. the download / export links).
  const site = req.headers.get('sec-fetch-site')
  if (site === 'same-origin' || site === 'same-site') return NextResponse.next()

  // Fallback for clients that omit Sec-Fetch-Site: accept when the Origin or
  // Referer host matches the request host.
  const self = req.headers.get('host')
  const originHost = hostOf(req.headers.get('origin'))
  const refererHost = hostOf(req.headers.get('referer'))
  if (self && (originHost === self || refererHost === self)) return NextResponse.next()

  // A cross-site / bare programmatic request (curl, bot, embedded from another
  // site) reaches here and is refused.
  return new NextResponse(
    JSON.stringify({ error: 'This endpoint is only available from within the MCRDB application.' }),
    { status: 403, headers: { 'content-type': 'application/json' } },
  )
}

export const config = {
  matcher: '/api/:path*',
}
