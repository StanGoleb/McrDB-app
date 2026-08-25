import { NextResponse } from 'next/server'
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

    return NextResponse.json(stripPidentQcov(row))
  } catch (err: any) {
    console.error('protein detail route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}