// Client-side persistence for user "collections" (named, saved sets of protein
// ids). Stored in localStorage — the previous cookie store capped at ~4 KB, so
// once a few hundred ids accumulated across several searches the browser
// silently dropped the ENTIRE cookie, losing every collection. localStorage
// gives ~5 MB and is never sent to the server.

export type CollectionEntry = {
  id: string
  name: string
  createdAt: number
  filters?: { families?: string[]; subfamilies?: string[]; hosts?: string[] }
  ids?: string[]
  count?: number
}

const KEY = 'mcr_collections'

export function readCollections(): CollectionEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw == null) return migrateFromCookie()
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

export function writeCollections(arr: CollectionEntry[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(KEY, JSON.stringify(arr))
  } catch {
    // Quota is effectively unreachable for id lists; never throw on write.
  }
}

// One-time carry-over from the old cookie store so existing users keep their
// saved collections. Runs only when localStorage has no entry yet.
function migrateFromCookie(): CollectionEntry[] {
  try {
    const c = document.cookie.split('; ').find((s) => s.startsWith(KEY + '='))
    if (!c) return []
    const arr = JSON.parse(decodeURIComponent(c.split('=')[1] || ''))
    if (Array.isArray(arr) && arr.length > 0) {
      window.localStorage.setItem(KEY, JSON.stringify(arr))
      document.cookie = `${KEY}=; path=/; max-age=0` // expire the old cookie
      return arr
    }
  } catch {
    // fall through
  }
  return []
}
