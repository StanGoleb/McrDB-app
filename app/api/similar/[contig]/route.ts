import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { NEIGHBOURHOOD_FLANK_BP } from '@/lib/constants'
import { getDb } from '@/lib/server/db'
import { clusterLevel } from '@/lib/server/clusterLevel'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Find mcr contigs whose gene neighbourhood is SIMILAR (not necessarily
// identical) to a given contig. Returns the query and the top matches with a
// to-scale gene layout for a side-by-side, clinker-style comparison drawn from
// our own data.
//
// Similarity is measured on the sequence clusters of the flanking genes, the
// same way the neighbourhood grouping measures it. This route used to compare
// the GenBank product strings instead, which the grouping explicitly rejects:
// product text is free text, so "IS26 family transposase" and "transposase
// IS26" are the same gene counted as two, and the same locus can look unlike
// itself. The two views now answer the question the same way.

const STOP = new Set(['hypothetical protein', ''])
const TOP = 12
// The neighbourhood is the same width here as everywhere else it is
// measured; this route used to carry its own narrower value.
const WINDOW = NEIGHBOURHOOD_FLANK_BP

type CdsRow = { start: number; end: number; strand: number; product: string; is_mcr: number }

export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const contig = String(params?.contig ?? '')
    if (!contig) return NextResponse.json({ error: 'contig required' }, { status: 400 })
    const db = getDb('genomes')

    const level = clusterLevel(new URL(_request.url).searchParams.get('level'))

    const qprod = (db.prepare('SELECT cluster FROM contig_clusters WHERE nuc_core = ? AND level = ?')
      .all(contig, level) as Array<{ cluster: string }>).map((r) => r.cluster)
    if (qprod.length === 0) {
      return NextResponse.json({ contig, level, tracks: [], productIndex: {}, note: 'no annotated gene neighbourhood indexed for this contig' })
    }
    const qset = new Set(qprod)

    const ph = qprod.map(() => '?').join(',')
    const cand = db
      .prepare(`SELECT cc.nuc_core AS contig, COALESCE(cd.assembly, '') AS assembly, COUNT(*) AS shared
                FROM contig_clusters cc
                LEFT JOIN (SELECT nuc_core, MIN(assembly) AS assembly FROM contig_cds GROUP BY nuc_core) cd
                  ON cd.nuc_core = cc.nuc_core
                WHERE cc.level = ? AND cc.cluster IN (${ph}) AND cc.nuc_core != ?
                GROUP BY cc.nuc_core ORDER BY shared DESC LIMIT 400`)
      .all(level, ...qprod, contig) as Array<{ contig: string; assembly: string; shared: number }>

    // Fetch each candidate's full product set, so we can (a) compute Jaccard and
    // (b) collapse identical neighbourhoods to one representative row. Showing 12
    // near-identical twins is useless; we want 12 DISTINCT similar variants.
    const candProducts = new Map<string, string[]>()
    if (cand.length) {
      const cc = cand.map((c) => c.contig)
      const ph2 = cc.map(() => '?').join(',')
      for (const r of db.prepare(`SELECT nuc_core AS contig, cluster FROM contig_clusters WHERE level = ? AND nuc_core IN (${ph2})`).all(level, ...cc) as Array<{ contig: string; cluster: string }>) {
        const arr = candProducts.get(r.contig)
        if (arr) arr.push(r.cluster); else candProducts.set(r.contig, [r.cluster])
      }
    }
    const seenSig = new Set<string>()
    const ranked: Array<{ contig: string; assembly: string; shared: number; jaccard: number }> = []
    for (const c of cand) { // cand is already ordered by shared desc
      const prods = candProducts.get(c.contig) ?? []
      const sig = [...prods].sort().join('|')
      if (seenSig.has(sig)) continue // collapse identical neighbourhoods
      seenSig.add(sig)
      const total = prods.length || c.shared
      ranked.push({ contig: c.contig, assembly: c.assembly, shared: c.shared, jaccard: c.shared / (qset.size + total - c.shared) })
      if (ranked.length >= TOP) break
    }

    const layout = (nuc: string): CdsRow[] | null => {
      const genes = db.prepare('SELECT start, end, strand, product, is_mcr FROM contig_cds WHERE nuc_core = ?').all(nuc) as CdsRow[]
      const mcr = genes.filter((g) => g.is_mcr)
      if (!mcr.length) return null
      const center = (mcr[0].start + mcr[0].end) / 2
      const mstr = mcr[0].strand >= 0 ? 1 : -1
      return genes
        .filter((g) => Math.abs((g.start + g.end) / 2 - center) <= WINDOW)
        .map((g) => {
          const rs = (g.start - center) * mstr
          const re = (g.end - center) * mstr
          return { start: Math.round(Math.min(rs, re)), end: Math.round(Math.max(rs, re)), strand: (g.strand >= 0 ? 1 : -1) * mstr, product: g.product, is_mcr: g.is_mcr }
        })
        .sort((a, b) => a.start - b.start)
    }
    const qassembly = (db.prepare('SELECT assembly FROM contig_cds WHERE nuc_core = ? LIMIT 1').get(contig) as { assembly?: string } | undefined)?.assembly ?? ''

    const tracks = [
      { contig, assembly: qassembly, shared: qset.size, jaccard: 1, isQuery: true, genes: layout(contig) },
      ...ranked.map((r) => ({ contig: r.contig, assembly: r.assembly, shared: r.shared, jaccard: r.jaccard, isQuery: false, genes: layout(r.contig) })),
    ].filter((t) => t.genes && t.genes.length) as Array<{ contig: string; assembly: string; shared: number; jaccard: number; isQuery: boolean; genes: CdsRow[] }>

    const freq = new Map<string, number>()
    for (const t of tracks) for (const g of t.genes) {
      if (g.is_mcr) continue
      const p = (g.product || '').trim().toLowerCase()
      if (!STOP.has(p)) freq.set(p, (freq.get(p) ?? 0) + 1)
    }
    const productIndex: Record<string, number> = {}
    Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).forEach(([p], i) => { productIndex[p] = i })

    return NextResponse.json({ contig, level, count: ranked.length, tracks, productIndex })
  } catch (err: any) {
    return serverError('similar/[contig]', err)
  }
}
