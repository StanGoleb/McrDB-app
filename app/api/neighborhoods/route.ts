import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, clampPage, clampPageSize, escapeLike } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Browse the gene-neighbourhood SIMILARITY GROUPS produced by the sequence
// clustering (pipeline stages 23 / 23b): flanking proteins clustered by
// sequence into gene families, loci reduced to distinct arrangements, and
// arrangements grouped by shared family content.
//
// An earlier pass grouped these loci by the free text of their flanking gene
// products (stage 19). It was superseded because annotation wording splits
// identical loci apart, and its tables have been dropped: it resolved 23,752
// types where the sequence clustering resolves 7,641 arrangements from the same
// loci.
//
// Query parameters:
//   q=...            substring search in the group's flanking-gene products
//   family=a,b       only groups containing one of these mcr families
//   crossFamily=1    only groups spanning more than one named mcr family
//   minVariants=N    minimum number of distinct arrangements in the group
//   sortBy/sortDir   contigs | group_id | variants
//   page/pageSize    pagination over the filtered set

const SORT_SQL: Record<string, string> = {
  contigs: 'n_contigs',
  group_id: 'g.group_id',
  variants: 'n_variants',
}

// Per-group aggregates: contigs, distinct arrangements, family breakdown and
// the most frequent flanking products. They scan the whole genomes database
// (~0.25 s on the event loop) and depend on nothing in the request, while the
// data is read-only for the life of the process, so they are computed once.
type GroupAggregates = {
  base: Array<{ group_id: number; n_contigs: number; n_variants: number }>
  famRows: Array<{ group_id: number; family: string; n: number }>
  prodRows: Array<{ group_id: number; product: string; n: number }>
}
const held = globalThis as unknown as { __mcrdbGroupAggregates?: GroupAggregates }

function groupAggregates(): GroupAggregates {
  if (held.__mcrdbGroupAggregates) return held.__mcrdbGroupAggregates
  const db = getDb('genomes')
  const base = db.prepare(`
    SELECT g.group_id                              AS group_id,
           COUNT(DISTINCT g.contig)                AS n_contigs,
           (SELECT COUNT(*) FROM (SELECT DISTINCT variant_idx FROM contig_variant v
                                   WHERE v.group_id = g.group_id)) AS n_variants
    FROM contig_group g
    GROUP BY g.group_id`).all() as Array<{ group_id: number; n_contigs: number; n_variants: number }>

  const famRows = db.prepare(`
    SELECT g.group_id AS group_id,
           COALESCE(NULLIF(TRIM(h.mcr_family), ''), 'missing') AS family,
           COUNT(DISTINCT g.contig) AS n
    FROM contig_group g
    JOIN hits h ON h.nuc_core = g.contig AND h.is_mcr = 1
    GROUP BY g.group_id, family`).all() as Array<{ group_id: number; family: string; n: number }>

  const prodRows = db.prepare(`
    SELECT group_id, product, COUNT(*) AS n
    FROM group_variant_genes
    WHERE is_mcr = 0 AND product IS NOT NULL AND TRIM(product) <> ''
    GROUP BY group_id, product`).all() as Array<{ group_id: number; product: string; n: number }>
  held.__mcrdbGroupAggregates = { base, famRows, prodRows }
  return held.__mcrdbGroupAggregates
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim()
    const familyParam = (url.searchParams.get('family') ?? '').trim()
    const families = familyParam ? familyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
    const crossFamily = url.searchParams.get('crossFamily') === '1'
    const minVarRaw = Number(url.searchParams.get('minVariants') ?? '1')
    const minVariants = Number.isFinite(minVarRaw) && minVarRaw >= 1 ? Math.floor(minVarRaw) : 1
    const page = clampPage(url.searchParams.get('page'))
    const pageSize = clampPageSize(url.searchParams.get('pageSize'), 50, 200)
    const sortBy = SORT_SQL[url.searchParams.get('sortBy') ?? ''] ?? 'n_contigs'
    const sortDir = url.searchParams.get('sortDir') === 'asc' ? 'ASC' : 'DESC'

    const { base, famRows, prodRows } = groupAggregates()

    const fams = new Map<number, Record<string, number>>()
    for (const r of famRows) {
      const m = fams.get(r.group_id) ?? {}
      m[r.family] = (m[r.family] ?? 0) + r.n
      fams.set(r.group_id, m)
    }
    const prods = new Map<number, string>()
    const byGroup = new Map<number, Array<{ product: string; n: number }>>()
    for (const r of prodRows) {
      const a = byGroup.get(r.group_id) ?? []
      a.push({ product: r.product, n: r.n })
      byGroup.set(r.group_id, a)
    }
    for (const [gid, arr] of byGroup) {
      prods.set(gid, arr.sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.product).join(' | '))
    }

    let items = base.map((b) => ({
      group_id: b.group_id,
      n_contigs: b.n_contigs,
      n_variants: b.n_variants,
      families: fams.get(b.group_id) ?? {},
      n_families: Object.keys(fams.get(b.group_id) ?? {}).filter((f) => f !== 'missing').length,
      top_products: prods.get(b.group_id) ?? null,
    }))

    if (minVariants > 1) items = items.filter((i) => i.n_variants >= minVariants)
    if (crossFamily) items = items.filter((i) => i.n_families > 1)
    if (families.length > 0) items = items.filter((i) => families.some((f) => i.families[f]))
    if (q) {
      const needle = q.toLowerCase()
      items = items.filter((i) => (i.top_products ?? '').toLowerCase().includes(needle))
    }

    const dir = sortDir === 'ASC' ? 1 : -1
    const key = sortBy === 'g.group_id' ? 'group_id' : sortBy === 'n_variants' ? 'n_variants' : 'n_contigs'
    items.sort((a, b) => dir * ((a as any)[key] - (b as any)[key]) || a.group_id - b.group_id)

    const total = items.length
    const pageItems = items.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize)

    const familyFacet = Object.entries(
      famRows.reduce<Record<string, Set<number>>>((acc, r) => {
        (acc[r.family] ??= new Set()).add(r.group_id)
        return acc
      }, {}),
    ).map(([family, s]) => ({ family, types: s.size })).sort((a, b) => b.types - a.types)

    const totalContigs = base.reduce((s, b) => s + b.n_contigs, 0)
    const totalVariants = base.reduce((s, b) => s + b.n_variants, 0)

    return NextResponse.json({
      items: pageItems,
      total,
      page,
      pageSize,
      familyFacet,
      totalGroups: base.length,
      totalVariants,
      totalContigs,
    })
  } catch (err: any) {
    return serverError('neighborhoods', err)
  }
}
