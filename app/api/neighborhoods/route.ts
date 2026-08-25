import { NextResponse } from 'next/server'
import { getDb, clampPage, clampPageSize, escapeLike } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Browse the recurring gene-neighbourhood types with server-side filtering:
//   q=...            substring search in the flanking-gene products
//   family=a,b       only types whose family breakdown includes one of these
//   crossFamily=1    only types spanning more than one mcr family
//   minSize=N        minimum contig count (default 2 = hide singletons)
//   sortBy/sortDir   size | type_id | families (count of families)
//   page/pageSize    pagination over the filtered set
// `families` is a JSON object column ({"mcr-1": 123, ...}), queried with the
// SQLite JSON1 functions so family matching is exact-key, not substring.

const SORT_SQL: Record<string, string> = {
  size: 'size',
  type_id: 'type_id',
  families: 'n_families',
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim()
    const familyParam = (url.searchParams.get('family') ?? '').trim()
    const families = familyParam ? familyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
    const crossFamily = url.searchParams.get('crossFamily') === '1'
    const minSizeRaw = Number(url.searchParams.get('minSize') ?? '2')
    const minSize = Number.isFinite(minSizeRaw) && minSizeRaw >= 1 ? Math.floor(minSizeRaw) : 2
    const page = clampPage(url.searchParams.get('page'))
    const pageSize = clampPageSize(url.searchParams.get('pageSize'), 50, 200)
    const sortBy = SORT_SQL[url.searchParams.get('sortBy') ?? ''] ?? 'size'
    const sortDir = url.searchParams.get('sortDir') === 'asc' ? 'ASC' : 'DESC'

    const db = getDb('genomes')

    const where: string[] = ['size >= ?']
    const params: any[] = [minSize]
    if (q) {
      where.push(`top_products LIKE ? ESCAPE '\\'`)
      params.push(`%${escapeLike(q)}%`)
    }
    if (families.length > 0) {
      where.push(`EXISTS (SELECT 1 FROM json_each(neighborhood_types.families) je WHERE je.key IN (${families.map(() => '?').join(',')}))`)
      params.push(...families)
    }
    if (crossFamily) {
      where.push(`(SELECT COUNT(*) FROM json_each(neighborhood_types.families)) >= 2`)
    }
    const whereSql = `WHERE ${where.join(' AND ')}`

    const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM neighborhood_types ${whereSql}`).get(...params) as any
    const total = Number(totalRow?.cnt ?? 0)

    const rows = db
      .prepare(
        `SELECT type_id, size, families, top_products, rep_assembly,
                (SELECT COUNT(*) FROM json_each(neighborhood_types.families)) AS n_families
         FROM neighborhood_types
         ${whereSql}
         ORDER BY ${sortBy} ${sortDir}, type_id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, (page - 1) * pageSize)

    const items = (rows as any[]).map((r) => {
      let fams: Record<string, number> = {}
      try { fams = JSON.parse(r.families || '{}') } catch {}
      return { type_id: r.type_id, size: r.size, families: fams, n_families: r.n_families, top_products: r.top_products, rep_assembly: r.rep_assembly }
    })

    // Facets for the filter UI: how many types mention each family (unfiltered).
    const familyFacet = db
      .prepare(`SELECT je.key AS family, COUNT(*) AS types FROM neighborhood_types, json_each(neighborhood_types.families) je GROUP BY je.key ORDER BY types DESC`)
      .all()

    const totals = db.prepare('SELECT COUNT(*) AS types, SUM(size) AS loci FROM neighborhood_types').get() as any
    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      familyFacet,
      totalTypes: totals.types,
      totalLoci: totals.loci,
    })
  } catch (err: any) {
    return NextResponse.json({ error: String(err?.message || err) }, { status: 500 })
  }
}
