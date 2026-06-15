import { NextResponse } from 'next/server'
import { getDb, clampPage, clampPageSize } from '@/lib/server/db'

type GenomeRow = {
  assembly_accession: string
  ncbi_url: string | null
  n_contigs_total: number | null
  n_contigs_mcr: number | null
  n_contigs_coex: number | null
  annotated_environment: string | null
}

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

    const db = getDb('genomes')

    const totalRow = db.prepare('SELECT COUNT(*) AS cnt FROM assemblies').get()
    const total = totalRow ? Number(totalRow.cnt ?? 0) : 0
    const rows = db
      .prepare(
        `SELECT assembly_id, ncbi_url, n_contigs_total, n_contigs_mcr, n_contigs_coex, annotated_environment
         FROM assemblies
         ORDER BY assembly_id
         LIMIT ? OFFSET ?`,
      )
      .all(pageSize, offset)

    return NextResponse.json({ items: rows.map(shapeGenomeRow), total })
  } catch (err: any) {
    console.error('genomes route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}