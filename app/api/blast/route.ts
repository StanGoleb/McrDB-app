import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'
import { searchProtein, MAX_QUERY_LEN } from '@/lib/server/mmseqs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const PROTEIN = /^[ACDEFGHIKLMNPQRSTVWYBXZJUO*]+$/i

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const raw = String(body?.sequence ?? '').replace(/\r/g, '')
    // If FASTA, take the first record and drop its header line; then keep only
    // amino-acid letters (and *), so pasted headers / numbers / gaps are ignored.
    let seqText = raw
    if (raw.trimStart().startsWith('>')) {
      seqText = raw.trimStart().replace(/^>[^\n]*\n?/, '').split(/^>/m)[0]
    }
    const clean = seqText.replace(/[^A-Za-z*]/g, '').toUpperCase()

    if (clean.length < 10) return NextResponse.json({ error: 'Please paste a protein sequence (at least 10 residues).' }, { status: 400 })
    if (clean.length > MAX_QUERY_LEN) return NextResponse.json({ error: `Sequence too long (${clean.length} aa; max ${MAX_QUERY_LEN}).` }, { status: 400 })
    if (!PROTEIN.test(clean)) return NextResponse.json({ error: 'This does not look like a protein sequence (unexpected characters).' }, { status: 400 })

    const hits = await searchProtein(clean.toUpperCase())

    // Enrich hits with record metadata for display / linking.
    const db = getDb('proteins')
    const meta = new Map<string, any>()
    const ids = hits.map((h) => h.target)
    if (ids.length) {
      const ph = ids.map(() => '?').join(',')
      const rows = db
        .prepare(`SELECT mcrdb_id, src_mcr_family, src_mcr_subfamily, mcrdb_closest_subfamily, src_organism FROM proteins WHERE mcrdb_id IN (${ph})`)
        .all(...ids)
      for (const r of rows as any[]) meta.set(r.mcrdb_id, r)
    }
    const items = hits.map((h) => ({ ...h, ...(meta.get(h.target) || {}) }))
    return NextResponse.json({ queryLength: clean.length, count: items.length, items })
  } catch (err: any) {
    console.error('blast route error', err)
    return NextResponse.json({ error: 'Search failed. ' + String(err?.message || err) }, { status: 500 })
  }
}
