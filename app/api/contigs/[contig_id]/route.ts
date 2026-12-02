import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb } from '@/lib/server/db'
import { assembleContigs, contigScope, CONTIG_COLUMNS, type ContigRow } from '@/lib/server/contigs'

// One contig with its genes, for the gene map on a protein record. Keyed on
// the contig itself rather than its assembly, so plasmids and other contigs
// deposited without an assembly are covered too.
export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const contigId = String(params?.contig_id ?? '').trim()
    if (!contigId) return NextResponse.json({ error: 'contig_id is required' }, { status: 400 })

    const db = getDb('genomes')
    const contig = db
      .prepare(`SELECT ${CONTIG_COLUMNS} FROM contigs WHERE contig_id = ?`)
      .get(contigId) as ContigRow | undefined
    if (!contig) return NextResponse.json({ error: 'contig not found' }, { status: 404 })

    const { contigs } = assembleContigs(db, [contig], contigScope(contig))
    return NextResponse.json({ contig: contigs[0] })
  } catch (err: any) {
    return serverError('contigs/[contig_id]', err)
  }
}
