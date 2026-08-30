import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb } from '@/lib/server/db'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const family = url.searchParams.get('family')
    const subfamily = url.searchParams.get('subfamily')

    const db = getDb('proteins')

    if (!family && !subfamily) {
      return NextResponse.json({ min_pident: null, min_qcov: null, count: 0 })
    }

    const families = family ? family.split(',').map((s) => s.trim()).filter(Boolean) : []
    const subfamilies = subfamily ? subfamily.split(',').map((s) => s.trim()).filter(Boolean) : []

    // These numbers set the bounds of the identity and coverage sliders, so they
    // have to be measured over the same rows the list shows: with the annotated
    // filter off, the lineage is read from the closest-homolog call as well.
    const annotatedOnly = url.searchParams.get('annotatedOnly') !== 'false'
    const lineage = (values: string[], column: string): string | null => {
      if (values.length === 0) return null
      const test = (col: string) =>
        values.length === 1 ? `${col} = ?` : `${col} IN (${values.map(() => '?').join(',')})`
      if (annotatedOnly) return test(`src_mcr_${column}`)
      return `(${test(`src_mcr_${column}`)} OR ${test(`mcrdb_closest_${column}`)})`
    }

    const where: string[] = []
    const params: unknown[] = []
    const familySql = lineage(families, 'family')
    if (familySql) {
      where.push(familySql)
      params.push(...families)
      if (!annotatedOnly) params.push(...families)
    }

    const subfamilySql = lineage(subfamilies, 'subfamily')
    if (subfamilySql) {
      where.push(subfamilySql)
      params.push(...subfamilies)
      if (!annotatedOnly) params.push(...subfamilies)
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

    const row = db.prepare(`SELECT MIN(mcrdb_closest_pident) AS min_pident, MIN(mcrdb_closest_qcov) AS min_qcov, COUNT(*) AS cnt FROM proteins ${whereSql}`).get(...params)

    return NextResponse.json({ min_pident: row?.min_pident ?? null, min_qcov: row?.min_qcov ?? null, count: row?.cnt ?? 0 })
  } catch (err: any) {
    return serverError('proteins/stats', err)
  }
}
