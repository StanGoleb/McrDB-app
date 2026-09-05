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

    // Colours are keyed on what a family CONTAINS, not on what MMseqs called it.
    //
    // Each level is clustered independently, so a family whose membership barely
    // changes is still handed a different representative accession: keying on the
    // accession, only 45-82% of genes kept their colour between 90% and 80%.
    // Keying on the family's smallest member gene, 90-100% do. A family that does
    // not change keeps its smallest member and so its colour; when two merge, the
    // union's smallest member is the smallest of one of them, so that half holds
    // still and the other moves to meet it. What is left moving is the merge
    // itself, which is what the reader changed the level to see.
    //
    // Assignment runs over the keys of all four levels at once, so a colour is
    // never a function of the level on screen.
    const all = db
      .prepare(`SELECT contig, rel_start, cluster90, cluster80, cluster70, cluster60
                FROM group_variant_genes WHERE group_id = ?`)
      .all(id) as Array<{ contig: string; rel_start: number; cluster90: string; cluster80: string; cluster70: string; cluster60: string }>

    const LEVELS = ['cluster90', 'cluster80', 'cluster70', 'cluster60'] as const
    /** Smallest member gene of each family, per level. */
    const keyOf: Record<string, Map<string, string>> = {}
    for (const col of LEVELS) {
      const m = new Map<string, string>()
      for (const r of all) {
        const cluster = r[col]
        if (!cluster) continue
        // Zero-padded so the comparison orders by position, not by digit string.
        const member = `${r.contig}:${String(r.rel_start).padStart(10, '0')}`
        const seen = m.get(cluster)
        if (seen === undefined || member < seen) m.set(cluster, member)
      }
      keyOf[col] = m
    }

    const byKey = familyColors(LEVELS.flatMap((col) => Array.from(keyOf[col].values())))
    const colors: Record<string, string> = {}
    for (const [cluster, key] of keyOf[clusterColumn(level)]) colors[cluster] = byKey[key]

    return NextResponse.json({ groupId: id, level, variants, columns, colors, totalContigs, totalVariants, hasClinker })
  } catch (err: any) {
    return serverError('group/[id]', err)
  }
}
