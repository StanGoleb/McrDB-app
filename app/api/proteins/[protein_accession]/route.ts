import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

function stripPidentQcov(row: any) {
  const { pident, qcov, ...rest } = row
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
    const row = db
      .prepare(
        `SELECT *
         FROM proteins
         WHERE protein_accession = ? OR protein_id = ?
         LIMIT 1`,
      )
      .get(proteinAcc, proteinAcc)

    if (!row) {
      return NextResponse.json({ error: 'protein not found' }, { status: 404 })
    }

    return NextResponse.json(stripPidentQcov(row))
  } catch (err: any) {
    console.error('protein detail route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}