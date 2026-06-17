import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

// Family co-occurrence matrix: how often two mcr families are found together in
// the same assembly (genome) or the same nucleotide (contig). Diagonal = total
// units carrying that family; off-diagonal[i][j] = units carrying BOTH.
export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const level = url.searchParams.get('level') === 'contig' ? 'contig' : 'assembly'
    const unitCol = level === 'contig' ? 'src_nucleotide_accession' : 'src_assembly_accession'

    const db = getDb('proteins')
    const rows = db.prepare(
      `SELECT ${unitCol} AS unit, mcrdb_closest_family AS fam
         FROM proteins
        WHERE ${unitCol} IS NOT NULL AND TRIM(${unitCol}) <> ''
          AND mcrdb_closest_family IS NOT NULL AND TRIM(mcrdb_closest_family) <> ''
          AND LOWER(mcrdb_closest_family) <> 'missing'`
    ).all() as Array<{ unit: string; fam: string }>

    const unitToFams = new Map<string, Set<string>>()
    for (const r of rows) {
      let s = unitToFams.get(r.unit)
      if (!s) { s = new Set(); unitToFams.set(r.unit, s) }
      s.add(r.fam)
    }

    const numOf = (s: string) => { const m = s.match(/(\d+)/); return m ? parseInt(m[1], 10) : 0 }
    const famSet = new Set<string>()
    for (const s of unitToFams.values()) for (const f of s) famSet.add(f)
    const families = Array.from(famSet).sort((a, b) => (numOf(a) - numOf(b)) || a.localeCompare(b))
    const idx = new Map(families.map((f, i) => [f, i] as const))
    const n = families.length

    const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0))
    let coUnits = 0
    for (const s of unitToFams.values()) {
      const ids = Array.from(s).map((f) => idx.get(f)!).sort((a, b) => a - b)
      if (ids.length >= 2) coUnits++
      for (let i = 0; i < ids.length; i++) {
        matrix[ids[i]][ids[i]]++
        for (let j = i + 1; j < ids.length; j++) {
          matrix[ids[i]][ids[j]]++
          matrix[ids[j]][ids[i]]++
        }
      }
    }

    return NextResponse.json({
      level,
      families,
      matrix,
      totalUnits: unitToFams.size,
      coUnits,
      unitLabel: level === 'contig' ? 'contigs' : 'assemblies',
    })
  } catch (err: any) {
    console.error('cooccurrence route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
