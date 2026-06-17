import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

// UpSet-style data for mcr family combinations: per unit (assembly genome, or
// nucleotide contig) the multiset of closest families {family: copy_count};
// units sharing the same multiset form a "signature". Returns signatures sorted
// by how many units carry them, restricted to units with >= minCds mcr CDS
// (multi-CDS), matching the original multicds UpSet analysis.
export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const level = url.searchParams.get('level') === 'contig' ? 'contig' : 'assembly'
    const unitCol = level === 'contig' ? 'src_nucleotide_accession' : 'src_assembly_accession'
    const minCds = Math.max(1, parseInt(url.searchParams.get('minCds') || '2', 10) || 2)

    const db = getDb('proteins')
    const rows = db.prepare(
      `SELECT ${unitCol} AS unit, mcrdb_closest_family AS fam
         FROM proteins
        WHERE ${unitCol} IS NOT NULL AND TRIM(${unitCol}) <> ''
          AND mcrdb_closest_family IS NOT NULL AND TRIM(mcrdb_closest_family) <> ''
          AND LOWER(mcrdb_closest_family) <> 'missing'`
    ).all() as Array<{ unit: string; fam: string }>

    const unitCounts = new Map<string, Map<string, number>>()
    for (const r of rows) {
      let m = unitCounts.get(r.unit)
      if (!m) { m = new Map(); unitCounts.set(r.unit, m) }
      m.set(r.fam, (m.get(r.fam) || 0) + 1)
    }

    const numOf = (s: string) => { const m = s.match(/(\d+)/); return m ? parseInt(m[1], 10) : 0 }
    const sigMap = new Map<string, { families: Record<string, number>; count: number }>()
    let totalUnits = 0
    for (const m of unitCounts.values()) {
      let total = 0
      for (const c of m.values()) total += c
      if (total < minCds) continue
      totalUnits++
      const fams = Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]))
      const key = fams.map(([f, c]) => `${f}:${c}`).join('|')
      let s = sigMap.get(key)
      if (!s) { s = { families: Object.fromEntries(fams), count: 0 }; sigMap.set(key, s) }
      s.count++
    }

    const signatures = Array.from(sigMap.values()).sort((a, b) => b.count - a.count)
    const famSet = new Set<string>()
    for (const s of signatures) for (const f of Object.keys(s.families)) famSet.add(f)
    const families = Array.from(famSet).sort((a, b) => (numOf(a) - numOf(b)) || a.localeCompare(b))

    return NextResponse.json({
      level,
      minCds,
      families,
      signatures,
      totalUnits,
      unitLabel: level === 'contig' ? 'contigs' : 'assemblies',
    })
  } catch (err: any) {
    console.error('cooccurrence route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
