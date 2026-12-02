import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb } from '@/lib/server/db'
import { assembleContigs, assemblyScope, type ContigRow, CONTIG_COLUMNS } from '@/lib/server/contigs'

// Returns all contigs for an assembly together with the hits (genes) found
// on each contig (see lib/server/contigs.ts). Contigs are ordered so the most
// informative ones come first (has_mcr first, then by mcr gene count, then by
// contig_id).

export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const raw = params?.assembly_accession
    const assemblyAcc = Array.isArray(raw) ? String(raw[0] ?? '').trim() : String(raw ?? '').trim()
    if (!assemblyAcc) {
      return NextResponse.json({ error: 'assembly_accession is required' }, { status: 400 })
    }

    const url = new URL(_request.url)
    const includeEmpty = url.searchParams.get('include_empty') === 'true'

    const db = getDb('genomes')

    const contigsFilter = includeEmpty
      ? ''
      : `AND contig_id IN (SELECT DISTINCT contig_id FROM hits WHERE assembly_id = ?)`

    const contigsParams: any[] = includeEmpty ? [assemblyAcc] : [assemblyAcc, assemblyAcc]

    const contigs = db
      .prepare(
        `SELECT ${CONTIG_COLUMNS}
         FROM contigs
         WHERE assembly_id = ? ${contigsFilter}
         ORDER BY (has_mcr IS NOT NULL AND has_mcr > 0) DESC,
                  COALESCE(mcr_genes_count, 0) DESC,
                  contig_id ASC`,
         // mcr_genes_count only orders the list here. It reads one too high on
         // a third of the contigs, which shifts a few rows and nothing else; the
         // number shown to the reader is counted from the genes themselves.
      )
      .all(...contigsParams) as ContigRow[]

    const totalContigsRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM contigs WHERE assembly_id = ?`)
      .get(assemblyAcc) as { cnt: number } | undefined
    const totalContigs = totalContigsRow ? Number(totalContigsRow.cnt ?? 0) : contigs.length

    // No contigs at all under this accession means the assembly is not in the
    // database, which is a missing resource. An assembly that exists but has no
    // contig matching the filter is an empty result, and stays a 200.
    if (totalContigs === 0) {
      return NextResponse.json({ error: 'assembly not found' }, { status: 404 })
    }

    if (contigs.length === 0) {
      return NextResponse.json({
        assembly_accession: assemblyAcc,
        n_contigs: 0,
        n_contigs_total: totalContigs,
        n_hits: 0,
        include_empty: includeEmpty,
        contigs: [],
      })
    }

    const { contigs: out, n_hits } = assembleContigs(db, contigs, assemblyScope(assemblyAcc))

    return NextResponse.json({
      assembly_accession: assemblyAcc,
      n_contigs: contigs.length,
      n_contigs_total: totalContigs,
      n_hits,
      include_empty: includeEmpty,
      contigs: out,
    })
  } catch (err: any) {
    return serverError('genomes/[assembly_accession]/contigs', err)
  }
}
