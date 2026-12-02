import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, type Db } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Checked once per process: the databases are read-only while it runs.
let mcrContigIndex: boolean | null = null
function hasMcrContigIndex(db: Db): boolean {
  if (mcrContigIndex === null) {
    mcrContigIndex = Boolean(
      db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_contigs_mcr_by_contig'").get(),
    )
  }
  return mcrContigIndex
}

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
    // The contig's own attributes come along: a list of accessions is a list
    // of things to go and look up one at a time, and length, geNomad class and
    // replicon type are what a reader compares the contigs of one arrangement
    // by.
    //
    // A contig can carry more than one mcr gene, and the row shows one call.
    // MIN(h.rowid) fixes which: SQLite takes the other columns of an aggregate
    // row from the row holding the minimum, so the call shown is that of the
    // contig's first recorded mcr hit, whatever index the join is read from.
    //
    // Every contig in a neighbourhood group carries mcr. Saying so in the join
    // lets the contig's attributes be read from a partial index over the mcr
    // contigs alone (app/curation/add_summary_indexes.py) instead of one row
    // lookup per contig in a table of 3.3 million. The condition is added only
    // when that index exists, because without it the planner may answer the
    // join from the index on the flag and walk every mcr contig per row.
    const viaMcrIndex = hasMcrContigIndex(db) ? 'AND c.has_mcr = 1' : ''
    const items = db
      .prepare(
        `SELECT contig, assembly, mcr_family, mcr_subfamily, closest_subfamily, protein_key,
                length, genomad_classification, mob_rep_type, mcr_genes_count
         FROM (
           SELECT cv.contig, cv.assembly, h.mcr_family, h.mcr_subfamily, h.closest_subfamily, h.protein_key,
                  c.length, c.genomad_classification, c.mob_rep_type, c.mcr_genes_count,
                  MIN(h.rowid) AS first_hit
           FROM contig_variant cv
           LEFT JOIN hits h ON h.nuc_core = cv.contig AND h.is_mcr = 1
           LEFT JOIN contigs c ON c.nuc_core = cv.contig ${viaMcrIndex}
           WHERE cv.group_id = ? AND cv.variant_idx = ?
           GROUP BY cv.contig
           ORDER BY cv.assembly, cv.contig
           LIMIT 2000
         )`,
      )
      .all(id, v)
    return NextResponse.json({ groupId: id, variantIdx: v, total, count: items.length, items })
  } catch (err: any) {
    return serverError('group/[id]/variant/[v]', err)
  }
}
