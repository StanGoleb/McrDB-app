import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Every contig that carries a given context variant of a neighbourhood group, so
// a row in the arrangement drawing is not just one hand-picked example.
export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const id = Number(params?.id)
    const v = Number(params?.v)
    if (!Number.isInteger(id) || !Number.isInteger(v) || id < 0 || v < 0) {
      return NextResponse.json({ error: 'invalid group/variant' }, { status: 400 })
    }
    const db = getDb('genomes')
    const total = (db.prepare('SELECT COUNT(*) AS n FROM contig_variant WHERE group_id = ? AND variant_idx = ?').get(id, v) as { n: number }).n
    // A group or variant that does not exist is a missing resource, the same as
    // it is on /api/group/[id], not an empty one.
    if (total === 0) {
      return NextResponse.json({ error: 'group variant not found' }, { status: 404 })
    }
    const items = db
      .prepare(
        // The contig's own attributes come along: a list of accessions is a list
        // of things to go and look up one at a time, and length, geNomad class
        // and replicon type are what a reader compares the contigs of one
        // arrangement by.
        `SELECT cv.contig, cv.assembly, h.mcr_family, h.mcr_subfamily, h.closest_subfamily,
                c.length, c.genomad_classification, c.mob_rep_type, c.mcr_genes_count
         FROM contig_variant cv
         LEFT JOIN hits h ON h.nuc_core = cv.contig AND h.is_mcr = 1
         LEFT JOIN contigs c ON c.nuc_core = cv.contig
         WHERE cv.group_id = ? AND cv.variant_idx = ?
         GROUP BY cv.contig
         ORDER BY cv.assembly
         LIMIT 2000`,
      )
      .all(id, v)
    return NextResponse.json({ groupId: id, variantIdx: v, total, count: items.length, items })
  } catch (err: any) {
    return serverError('group/[id]/variant/[v]', err)
  }
}
