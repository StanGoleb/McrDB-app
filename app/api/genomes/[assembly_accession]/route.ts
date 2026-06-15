import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

function shapeGenomeRow(row: any) {
  return {
    assembly_accession: String(row.assembly_id ?? row.assembly_accession ?? ''),
    ncbi_url: row.ncbi_url ?? null,
    n_contigs_total: row.n_contigs_total ?? null,
    n_contigs_mcr: row.n_contigs_mcr ?? null,
    n_contigs_coex: row.n_contigs_coex ?? null,
    annotated_environment: row.annotated_environment ?? null,
  }
}

export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const raw = params?.assembly_accession
    const assemblyAcc = Array.isArray(raw) ? String(raw[0] ?? '').trim() : String(raw ?? '').trim()
    if (!assemblyAcc) {
      return NextResponse.json({ error: 'assembly_accession is required' }, { status: 400 })
    }

    const db = getDb('genomes')
    const row = db
      .prepare(
        `SELECT assembly_id, ncbi_url, n_contigs_total, n_contigs_mcr, n_contigs_coex, annotated_environment
         FROM assemblies
         WHERE assembly_id = ?`,
      )
      .get(assemblyAcc)

    if (!row) {
      return NextResponse.json({ error: 'genome not found' }, { status: 404 })
    }

    return NextResponse.json(shapeGenomeRow(row))
  } catch (err: any) {
    console.error('genomes detail route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}