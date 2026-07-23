import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// One gene-neighbourhood type: its summary plus the contigs that share it, so a
// user can jump from a single mcr contig to every other contig with the same
// flanking-gene arrangement.
export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const id = Number(params?.id)
    if (!Number.isInteger(id) || id < 0) {
      return NextResponse.json({ error: 'invalid neighbourhood id' }, { status: 400 })
    }
    const db = getDb('genomes')
    const type = db.prepare('SELECT type_id, size, families, top_products, rep_assembly, rep_contig FROM neighborhood_types WHERE type_id = ?').get(id)
    if (!type) return NextResponse.json({ error: 'neighbourhood not found' }, { status: 404 })

    const members = db
      .prepare(
        `SELECT assembly_id, contig_id, mcr_family, mcr_subfamily, closest_subfamily
         FROM hits
         WHERE neighborhood_type = ? AND is_mcr = 1
         GROUP BY assembly_id, contig_id
         ORDER BY assembly_id
         LIMIT 1000`,
      )
      .all(id)

    let families: Record<string, number> = {}
    try { families = JSON.parse((type as any).families || '{}') } catch {}

    // Synteny: flanking-gene layout of the member contigs, so the app can draw a
    // clinker-style comparison from our own data (mcr centred, genes coloured by
    // orthologue cluster).
    const genes = db
      .prepare('SELECT contig, assembly, rel_start, rel_end, strand, cluster, product, is_mcr FROM neighborhood_genes WHERE type_id = ? ORDER BY contig, rel_start')
      .all(id) as Array<{ contig: string; assembly: string; rel_start: number; rel_end: number; strand: number; cluster: string; product: string; is_mcr: number }>
    const trackMap = new Map<string, { contig: string; assembly: string; genes: Array<{ start: number; end: number; strand: number; cluster: string; product: string; is_mcr: number }> }>()
    const clusterCount = new Map<string, number>()
    for (const g of genes) {
      let tr = trackMap.get(g.contig)
      if (!tr) { tr = { contig: g.contig, assembly: g.assembly, genes: [] }; trackMap.set(g.contig, tr) }
      tr.genes.push({ start: g.rel_start, end: g.rel_end, strand: g.strand, cluster: g.cluster, product: g.product, is_mcr: g.is_mcr })
      if (!g.is_mcr && g.cluster) clusterCount.set(g.cluster, (clusterCount.get(g.cluster) ?? 0) + 1)
    }
    // Colour index per orthologue cluster, most frequent first.
    const clusterOrder = Array.from(clusterCount.entries()).sort((a, b) => b[1] - a[1]).map(([c]) => c)
    // Stable colour index per orthologue cluster (by frequency of appearance).
    const clusterIndex: Record<string, number> = {}
    clusterOrder.forEach((c, i) => { clusterIndex[c] = i })
    const tracks = Array.from(trackMap.values())

    return NextResponse.json({
      type: {
        type_id: (type as any).type_id,
        size: (type as any).size,
        families,
        top_products: (type as any).top_products,
        rep_assembly: (type as any).rep_assembly,
        rep_contig: (type as any).rep_contig,
      },
      count: members.length,
      members,
      synteny: { tracks, clusterIndex },
    })
  } catch (err: any) {
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 })
  }
}
