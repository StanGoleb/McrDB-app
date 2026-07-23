import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

function parseList(v: string | null) {
  return v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []
}

// UpSet-style data for mcr family (or subfamily) combinations. Per unit
// (assembly genome / nucleotide contig) the multiset of closest labels
// {label: copy_count}; units sharing a multiset form a "signature". Restricted
// to units with >= minCds mcr CDS (multi-CDS). Reacts to the table filters:
//   - a subfamily filter -> work at SUBFAMILY granularity, keep signatures that
//     contain any selected subfamily;
//   - else a family filter -> FAMILY granularity, keep signatures containing any
//     selected family;
//   - else -> family granularity, all signatures.
export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const level = url.searchParams.get('level') === 'contig' ? 'contig' : 'assembly'
    const unitCol = level === 'contig' ? 'src_nucleotide_accession' : 'src_assembly_accession'
    const minCds = Math.max(1, parseInt(url.searchParams.get('minCds') || '2', 10) || 2)

    const families = parseList(url.searchParams.get('family'))
    const subfamilies = parseList(url.searchParams.get('subfamily'))
    const gran: 'family' | 'subfamily' = subfamilies.length ? 'subfamily' : 'family'
    const labelCol = gran === 'subfamily' ? 'mcrdb_closest_subfamily' : 'mcrdb_closest_family'
    const filterSet = new Set(gran === 'subfamily' ? subfamilies : families)

    const db = getDb('proteins')
    const rows = db.prepare(
      `SELECT ${unitCol} AS unit, ${labelCol} AS lab
         FROM proteins
        WHERE ${unitCol} IS NOT NULL AND TRIM(${unitCol}) <> ''
          AND ${labelCol} IS NOT NULL AND TRIM(${labelCol}) <> '' AND LOWER(${labelCol}) <> 'missing'`
    ).all() as Array<{ unit: string; lab: string }>

    const unitCounts = new Map<string, Map<string, number>>()
    for (const r of rows) {
      let m = unitCounts.get(r.unit)
      if (!m) { m = new Map(); unitCounts.set(r.unit, m) }
      m.set(r.lab, (m.get(r.lab) || 0) + 1)
    }

    const numOf = (s: string) => { const m = s.match(/(\d+)/g); return m ? m.map(Number) : [0] }
    const labelSort = (a: string, b: string) => {
      const na = numOf(a), nb = numOf(b)
      for (let i = 0; i < Math.max(na.length, nb.length); i++) {
        if ((na[i] || 0) !== (nb[i] || 0)) return (na[i] || 0) - (nb[i] || 0)
      }
      return a.localeCompare(b)
    }

    const sigMap = new Map<string, { families: Record<string, number>; count: number }>()
    let totalUnits = 0
    for (const m of unitCounts.values()) {
      let total = 0
      for (const c of m.values()) total += c
      if (total < minCds) continue
      if (filterSet.size && !Array.from(m.keys()).some((k) => filterSet.has(k))) continue
      totalUnits++
      const labs = Array.from(m.entries()).sort((a, b) => labelSort(a[0], b[0]))
      const key = labs.map(([f, c]) => `${f}:${c}`).join('|')
      let s = sigMap.get(key)
      if (!s) { s = { families: Object.fromEntries(labs), count: 0 }; sigMap.set(key, s) }
      s.count++
    }

    const signatures = Array.from(sigMap.values()).sort((a, b) => b.count - a.count)
    const labSet = new Set<string>()
    for (const s of signatures) for (const f of Object.keys(s.families)) labSet.add(f)
    const labels = Array.from(labSet).sort(labelSort)

    return NextResponse.json({
      level,
      minCds,
      granularity: gran,
      families: labels,        // rows of the UpSet (families or subfamilies)
      signatures,
      totalUnits,
      unitLabel: level === 'contig' ? 'contigs' : 'assemblies',
      filtered: filterSet.size > 0,
    })
  } catch (err: any) {
    console.error('cooccurrence route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
