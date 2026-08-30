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

/**
 * Saves the collections. Returns false when the browser refused to store them.
 *
 * A collection of the whole table is around 400 kB of ids and the quota is
 * usually 5 MB, so a few large collections can reach it, and a private window
 * can refuse storage outright. Swallowing that silently tells the user their
 * collection was saved when it was not, so the failure is reported and the
 * caller says so.
 */
export function writeCollections(arr: CollectionEntry[]): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(KEY, JSON.stringify(arr))
    return true
  } catch {
    return false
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
