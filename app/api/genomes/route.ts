import { NextResponse } from 'next/server'
import { getDb, clampPage, clampPageSize, escapeLike } from '@/lib/server/db'

type GenomeRow = {
  assembly_accession: string
  ncbi_url: string | null
  n_contigs_total: number | null
  n_contigs_mcr: number | null
  n_contigs_coex: number | null
  annotated_environment: string | null
}

// Columns clients may sort by. Keys are the values the frontend sends; each maps
// to a real column in `assemblies`. Using an allowlist keeps the ORDER BY clause
// free of untrusted input (no SQL injection via ?sortBy=).
const SORT_COLUMNS: Record<string, string> = {
  assembly_accession: 'assembly_id',
  n_contigs_total: 'n_contigs_total',
  n_contigs_mcr: 'n_contigs_mcr',
  n_contigs_coex: 'n_contigs_coex',
  annotated_environment: 'annotated_environment',
}
const DEFAULT_SORT_COLUMN = 'assembly_id'

function shapeGenomeRow(row: any): GenomeRow {
  return {
    assembly_accession: String(row.assembly_id ?? row.assembly_accession ?? ''),
    ncbi_url: row.ncbi_url ?? null,
    n_contigs_total: row.n_contigs_total ?? null,
    n_contigs_mcr: row.n_contigs_mcr ?? null,
    n_contigs_coex: row.n_contigs_coex ?? null,
    annotated_environment: row.annotated_environment ?? null,
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const page = clampPage(url.searchParams.get('page'))
    const pageSize = clampPageSize(url.searchParams.get('pageSize'))
    const offset = (page - 1) * pageSize

    // Resolve sort against the allowlist; unknown/absent keys fall back to the
    // primary key so ordering is always deterministic.
    const sortColumn = SORT_COLUMNS[url.searchParams.get('sortBy') ?? ''] ?? DEFAULT_SORT_COLUMN
    const sortDir = url.searchParams.get('sortDir') === 'desc' ? 'DESC' : 'ASC'
    // Tie-break on the primary key for a stable page order across requests.
    const orderBy =
      sortColumn === DEFAULT_SORT_COLUMN
        ? `${sortColumn} ${sortDir}`
        : `${sortColumn} ${sortDir}, ${DEFAULT_SORT_COLUMN} ASC`

    // Optional filters: free-text accession search + exact environment match.
    const q = (url.searchParams.get('q') ?? '').trim()
    const environment = (url.searchParams.get('environment') ?? '').trim()
    const where: string[] = []
    const params: any[] = []
    if (q) {
      where.push(`assembly_id LIKE ? ESCAPE '\\'`)
      params.push(`%${escapeLike(q)}%`)
    }
    if (environment) {
      where.push('annotated_environment = ?')
      params.push(environment)
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

    const db = getDb('genomes')

    const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM assemblies ${whereSql}`).get(...params)
    const total = totalRow ? Number(totalRow.cnt ?? 0) : 0
    const rows = db
      .prepare(
        `SELECT assembly_id, ncbi_url, n_contigs_total, n_contigs_mcr, n_contigs_coex, annotated_environment
         FROM assemblies
         ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`,
      )
      .all(...params, pageSize, offset)

    // Distinct environment values for the filter dropdown (small, cheap).
    const environments = db
      .prepare(`SELECT DISTINCT annotated_environment AS env FROM assemblies WHERE annotated_environment IS NOT NULL AND annotated_environment != '' ORDER BY env`)
      .all()
      .map((r: any) => String(r.env))

    return NextResponse.json({ items: rows.map(shapeGenomeRow), total, environments })
  } catch (err: any) {
    console.error('genomes route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}