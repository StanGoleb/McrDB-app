import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

function parseList(value: string | null) {
  return value ? value.split(',').map((item) => item.trim()).filter(Boolean) : []
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const scope = url.searchParams.get('scope') === 'family' ? 'family' : 'country'
    const familyParam = url.searchParams.get('family')
    const subfamilyParam = url.searchParams.get('subfamily')

    const db = getDb('proteins')

    if (scope === 'family') {
      const rows = db.prepare(
        `SELECT
           COALESCE(NULLIF(TRIM(mcr_family), ''), 'missing') AS family,
           COUNT(*) AS count,
           COUNT(DISTINCT COALESCE(NULLIF(TRIM(mcr_subfamily), ''), 'missing')) AS subfamilyCount
         FROM proteins
         GROUP BY COALESCE(NULLIF(TRIM(mcr_family), ''), 'missing')
         ORDER BY family COLLATE NOCASE`
      ).all() as Array<{ family: string; count: number; subfamilyCount: number }>

      const out: Record<string, { count: number; subfamilyCount: number }> = {}
      for (const row of rows) {
        out[String(row.family)] = {
          count: Number(row.count) || 0,
          subfamilyCount: Number(row.subfamilyCount) || 0,
        }
      }

      return NextResponse.json(out)
    }

    const families = parseList(familyParam)
    const subfamilies = parseList(subfamilyParam)

    const where: string[] = ['country IS NOT NULL', "TRIM(country) <> ''"]
    const params: any[] = []

    if (families.length === 1) {
      where.push('mcr_family = ?')
      params.push(families[0])
    } else if (families.length > 1) {
      const placeholders = families.map(() => '?').join(',')
      where.push(`mcr_family IN (${placeholders})`)
      params.push(...families)
    }

    if (subfamilies.length === 1) {
      where.push('mcr_subfamily = ?')
      params.push(subfamilies[0])
    } else if (subfamilies.length > 1) {
      const placeholders = subfamilies.map(() => '?').join(',')
      where.push(`mcr_subfamily IN (${placeholders})`)
      params.push(...subfamilies)
    }

    const rows = db.prepare(
      `SELECT country, COUNT(*) AS count
       FROM proteins
       WHERE ${where.join(' AND ')}
       GROUP BY country
       ORDER BY count DESC, country COLLATE NOCASE`
    ).all(...params) as Array<{ country: string; count: number }>

    const out: Record<string, number> = {}
    for (const row of rows) {
      out[String(row.country)] = Number(row.count) || 0
    }

    return NextResponse.json(out)
  } catch (err: any) {
    console.error('metadata map error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}