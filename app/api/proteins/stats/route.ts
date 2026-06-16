import { NextResponse } from 'next/server'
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

    const where: string[] = []
    const params: any[] = []
    if (families.length === 1) {
      where.push('mcrdb_mcr_family = ?')
      params.push(families[0])
    } else if (families.length > 1) {
      const ph = families.map(() => '?').join(',')
      where.push(`mcrdb_mcr_family IN (${ph})`)
      params.push(...families)
    }

    if (subfamilies.length === 1) {
      where.push('mcrdb_mcr_subfamily = ?')
      params.push(subfamilies[0])
    } else if (subfamilies.length > 1) {
      const ph = subfamilies.map(() => '?').join(',')
      where.push(`mcrdb_mcr_subfamily IN (${ph})`)
      params.push(...subfamilies)
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

    const row = db.prepare(`SELECT MIN(mcrdb_closest_pident) AS min_pident, MIN(mcrdb_closest_qcov) AS min_qcov, COUNT(*) AS cnt FROM proteins ${whereSql}`).get(...params)

    return NextResponse.json({ min_pident: row?.min_pident ?? null, min_qcov: row?.min_qcov ?? null, count: row?.cnt ?? 0 })
  } catch (err: any) {
    console.error('proteins stats error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
