import { NextResponse } from 'next/server'
import { getDb, clampLimit } from '@/lib/server/db'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const family = url.searchParams.get('family')
    const subfamily = url.searchParams.get('subfamily')
    const pidentMin = Number(url.searchParams.get('pident_min') ?? '0')
    const qcovMin = Number(url.searchParams.get('qcov_min') ?? '0')
    const limit = clampLimit(url.searchParams.get('limit'))

    if (!family) {
      return NextResponse.json([], { status: 200 })
    }

    const db = getDb('mmseqs_index')

    const whereClauses: string[] = ['family = ?']
    const params: any[] = [family]
    if (subfamily) {
      whereClauses.push('subfamily = ?')
      params.push(subfamily)
    }
    whereClauses.push('pident >= ?')
    params.push(pidentMin)
    whereClauses.push('qcov >= ?')
    params.push(qcovMin)

    let sql = `SELECT target, MAX(pident) AS pident, MAX(qcov) AS qcov
               FROM mmseqs_hits
               WHERE ${whereClauses.join(' AND ')}
               GROUP BY target
               ORDER BY pident DESC`
    if (limit !== null) {
      sql += ` LIMIT ?`
      params.push(limit)
    }

    const stmt = db.prepare(sql)
    const rows = stmt.all(...params) as Array<{ target: string; pident: number; qcov: number }>

    const keyPrefix = subfamily ?? family
    const pidentKey = `${keyPrefix}_pident`
    const qcovKey = `${keyPrefix}_qcov`

    const out = rows.map((r) => ({ target: r.target, [pidentKey]: r.pident, [qcovKey]: r.qcov }))

    return NextResponse.json(out)
  } catch (err: any) {
    console.error('mmseqs-hits error', err)
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 })
  }
}
