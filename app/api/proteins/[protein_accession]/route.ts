import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, escapeLike } from '@/lib/server/db'

function stripPidentQcov(row: any) {
  const { mcrdb_pident, mcrdb_qcov, ...rest } = row
  return rest
}

export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const raw = params?.protein_accession
    const proteinAcc = Array.isArray(raw) ? String(raw[0] ?? '').trim() : String(raw ?? '').trim()
    if (!proteinAcc) {
      return NextResponse.json({ error: 'protein_accession is required' }, { status: 400 })
    }

    const db = getDb('proteins')
    // The URL param is normally the stable mcrdb_id; also accept the canonical
    // source accession and any cross-referenced source accession (dropped dup).
    const row = db
      .prepare(
        `SELECT *
         FROM proteins
         WHERE mcrdb_id = ?
            OR src_protein_accession = ?
            OR mcrdb_source_protein_accessions LIKE ? ESCAPE '\\'
         LIMIT 1`,
      )
      .get(proteinAcc, proteinAcc, `%"${escapeLike(proteinAcc)}"%`)

    if (!row) {
      return NextResponse.json({ error: 'protein not found' }, { status: 404 })
    }

    // How many records share this protein accession.
    //
    // A RefSeq WP_ accession names a protein, not a locus, so every genome
    // carrying an identical protein carries the same accession:
    // WP_049589868.1 is on 4,431 of our records. Returning one of them with no
    // word about the rest makes an arbitrary pick look like the answer, so the
    // count travels with it and the page can offer the others.
    const acc = (row as any).src_protein_accession
    const shared = acc
      ? Number((db.prepare('SELECT COUNT(*) AS n FROM proteins WHERE src_protein_accession = ?').get(acc) as any)?.n ?? 1)
      : 1

    return NextResponse.json({ ...stripPidentQcov(row), mcrdb_records_with_this_accession: shared })
  } catch (err: any) {
    return serverError('proteins/[protein_accession]', err)
  }
}