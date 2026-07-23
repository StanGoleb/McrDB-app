import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// The recurring gene-neighbourhood types, most common first. Singletons (unique
// contexts) are excluded from the browse list; a single contig still links to
// its own type from the genome view.
export async function GET() {
  try {
    const db = getDb('genomes')
    const rows = db
      .prepare(
        `SELECT type_id, size, families, top_products, rep_assembly
         FROM neighborhood_types
         WHERE size >= 2
         ORDER BY size DESC
         LIMIT 400`,
      )
      .all()
    const items = (rows as any[]).map((r) => {
      let families: Record<string, number> = {}
      try { families = JSON.parse(r.families || '{}') } catch {}
      return { type_id: r.type_id, size: r.size, families, top_products: r.top_products, rep_assembly: r.rep_assembly }
    })
    const totals = db.prepare('SELECT COUNT(*) AS types, SUM(size) AS loci FROM neighborhood_types').get()
    return NextResponse.json({ items, totalTypes: (totals as any).types, totalLoci: (totals as any).loci })
  } catch (err: any) {
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 })
  }
}
