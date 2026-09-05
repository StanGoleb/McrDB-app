import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import fs from 'node:fs'
import path from 'node:path'
import { getDb } from '@/lib/server/db'
import { clusterLevel, clusterColumn } from '@/lib/server/clusterLevel'
import { familyColors } from '@/lib/colors'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// One neighbourhood similarity group: its distinct context variants (each with
// how many contigs carry it) and their gene layouts, plus an ordered list of
// gene-family columns so the UI can draw a readable "which gene is where" grid
// alongside a to-scale drawing.

type Row = {
  contig: string; assembly: string; variant_size: number; variant_idx: number
  rel_start: number; rel_end: number; strand: number
  cluster: string; product: string; is_mcr: number
}

export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const id = Number(params?.id)
    if (!Number.isInteger(id) || id < 0) return NextResponse.json({ error: 'invalid group id' }, { status: 400 })
    const db = getDb('genomes')
    // Which orthologue clustering to colour by; the column name comes from a
    // fixed list, never from the request text.
    const level = clusterLevel(new URL(_request.url).searchParams.get('level'))
    const rows = db
      .prepare(`SELECT contig, assembly, variant_size, variant_idx, rel_start, rel_end, strand,
                       ${clusterColumn(level)} AS cluster, product, is_mcr
                FROM group_variant_genes WHERE group_id = ?
                ORDER BY variant_size DESC, contig, rel_start`)
      .all(id) as Row[]
    if (rows.length === 0) return NextResponse.json({ error: 'group not found' }, { status: 404 })

    const byContig = new Map<string, { contig: string; assembly: string; size: number; variantIdx: number; genes: Array<Omit<Row, 'contig' | 'assembly' | 'variant_size' | 'variant_idx'>> }>()
    for (const r of rows) {
      let v = byContig.get(r.contig)
      if (!v) { v = { contig: r.contig, assembly: r.assembly, size: r.variant_size, variantIdx: r.variant_idx, genes: [] }; byContig.set(r.contig, v) }
      v.genes.push({ rel_start: r.rel_start, rel_end: r.rel_end, strand: r.strand, cluster: r.cluster, product: r.product, is_mcr: r.is_mcr })
    }
    const variants = Array.from(byContig.values()).sort((a, b) => b.size - a.size)

    // Orthologue columns ordered by median position relative to the mcr.
    const pos = new Map<string, number[]>()
    const prod = new Map<string, Map<string, number>>()
    for (const r of rows) {
      const key = r.is_mcr ? 'MCR' : r.cluster
      if (!key) continue
      const mid = (r.rel_start + r.rel_end) / 2
      const arr = pos.get(key); if (arr) arr.push(mid); else pos.set(key, [mid])
      let pm = prod.get(key); if (!pm) { pm = new Map(); prod.set(key, pm) }
      pm.set(r.product, (pm.get(r.product) ?? 0) + 1)
    }
    const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
    const columns = Array.from(pos.entries())
      .map(([cluster, arr]) => {
        const pm = prod.get(cluster)!
        const label = Array.from(pm.entries()).sort((a, b) => b[1] - a[1])[0][0]
        return { cluster, label, median: median(arr), isMcr: cluster === 'MCR', present: new Set(arr).size }
      })
      .sort((a, b) => a.median - b.median)
      .map(({ cluster, label, median, isMcr }) => ({ cluster, label, median, isMcr }))

    // The whole group, not the part drawn.
    //
    // group_variant_genes holds only the representatives, capped at thirty
    // variants per group by the pipeline, because a figure with hundreds of
    // stacked loci cannot be read. Summing what is drawn therefore understates
    // the group: group 1 came out as 30 arrangements over 2,362 contigs where it
    // has 782 over 4,019. The totals are read from the full variant map, and the
    // page says how many of them are drawn.
    const totals = db
      .prepare(`SELECT COUNT(*) AS contigs, COUNT(DISTINCT variant_idx) AS variants
                FROM contig_variant WHERE group_id = ?`)
      .get(id) as { contigs: number; variants: number } | undefined
    const totalContigs = Number(totals?.contigs ?? 0) || variants.reduce((s, v) => s + v.size, 0)
    const totalVariants = Number(totals?.variants ?? 0) || variants.length
    // Whether a rendered clinker comparison figure exists for this group (same
    // location the /api/clinker/[group] route serves from).
    const hasClinker = fs.existsSync(path.join(process.env.MCRDB_DATA_DIR || '/data', 'clinker_groups', `g${id}.html`))

    // Colours are assigned over every family this group has at ANY of the four
    // identity levels, not over the level being drawn. That is what holds them
    // still: a family keeps its colour when the reader changes level, because
    // its slot was never a function of which level was on screen. Assigning per
    // level recoloured everything on every change — between 90% and 80% one
    // group keeps 24 of its 39 families and all of them used to move.
    const union = db
      .prepare(`SELECT DISTINCT cluster90 AS c FROM group_variant_genes WHERE group_id = ? AND cluster90 <> ''
                UNION SELECT DISTINCT cluster80 FROM group_variant_genes WHERE group_id = ? AND cluster80 <> ''
                UNION SELECT DISTINCT cluster70 FROM group_variant_genes WHERE group_id = ? AND cluster70 <> ''
                UNION SELECT DISTINCT cluster60 FROM group_variant_genes WHERE group_id = ? AND cluster60 <> ''`)
      .all(id, id, id, id) as Array<{ c: string }>
    const colors = familyColors(union.map((r) => r.c))

    return NextResponse.json({ groupId: id, level, variants, columns, colors, totalContigs, totalVariants, hasClinker })
  } catch (err: any) {
    return serverError('group/[id]', err)
  }
}
