import { NextResponse } from 'next/server'
import { getDb, clampLimit } from '@/lib/server/db'

// Full-text search (SQLite FTS5) across organism/strain/host/product/country/
// subfamily. Returns matching mcrdb_id list (used as targets by the table).
export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') || '').trim()
    const limit = clampLimit(url.searchParams.get('limit')) ?? 5000

    if (!q) return NextResponse.json({ ids: [], total: 0 })

    // Build a safe FTS5 query: each term becomes a quoted prefix match, AND-ed.
    const terms = q.split(/\s+/).map((t) => t.replace(/["*]/g, '')).filter(Boolean)
    if (terms.length === 0) return NextResponse.json({ ids: [], total: 0 })
    const ftsQuery = terms.map((t) => `"${t}"*`).join(' ')

    const db = getDb('proteins')
    const rows = db
      .prepare(`SELECT mcrdb_id FROM proteins_fts WHERE proteins_fts MATCH ? LIMIT ?`)
      .all(ftsQuery, limit) as Array<{ mcrdb_id: string }>

    const ids = rows.map((r) => r.mcrdb_id)
    return NextResponse.json({ ids, total: ids.length })
  } catch (err: any) {
    console.error('proteins search error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
