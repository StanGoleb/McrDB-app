import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Protect /api/* endpoints by requiring an API key provided via header x-api-key or cookie mcrdb_api_key.
// Keys are read from process.env.API_KEYS (comma-separated) or process.env.API_KEY
// By default the middleware enforces the check in production only. To enforce locally, set API_KEY_REQUIRED=1 in .env.local

// API key enforcement:
//   API_KEY_REQUIRED=0 -> always off (e.g. a public read-only deployment)
//   API_KEY_REQUIRED=1 -> always on
//   unset              -> on in production only
const required =
  process.env.API_KEY_REQUIRED === '0'
    ? false
    : process.env.API_KEY_REQUIRED === '1' || process.env.NODE_ENV === 'production'
let raw = process.env.API_KEYS || process.env.API_KEY || ''
let KEYS = raw.split(',').map(s => s.trim()).filter(Boolean)

export function middleware(req: any) {
  const { pathname } = req.nextUrl

  // Only protect API routes
  if (!pathname.startsWith('/api/')) return NextResponse.next()

  // Allow admin endpoints under /api/admin/ (used to set cookie locally)
  if (pathname.startsWith('/api/admin/')) return NextResponse.next()

  // If not required (development), allow
  if (!required) return NextResponse.next()

  const headerKey = req.headers.get('x-api-key') || ''
  let cookieKey = ''
  try {
    const c = req.cookies.get('mcrdb_api_key')
    cookieKey = c ? (typeof c === 'string' ? c : c.value) : ''
  } catch (err) {
    cookieKey = ''
  }
  const key = headerKey || cookieKey

  if (KEYS.length === 0) {
    // No keys configured -> deny (fail-safe)
    return new NextResponse(JSON.stringify({ error: 'API keys not configured' }), { status: 401, headers: { 'content-type': 'application/json' } })
  }

  if (key && KEYS.includes(key)) return NextResponse.next()

  return new NextResponse(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'content-type': 'application/json' } })
}

export const config = {
  matcher: '/api/:path*',
}
