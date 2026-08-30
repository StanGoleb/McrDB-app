import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, clampLimit } from '@/lib/server/db'

// The summary table is produced by the curation step, so a database that has not
// been through it still works, just slower. Checked once per process.
let bestHitsPresent: boolean | null = null
function hasBestHits(db: any): boolean {
  if (bestHitsPresent === null) {
    const row = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mmseqs_best_hits'").get()
    bestHitsPresent = Boolean(row)
    if (!bestHitsPresent) {
      console.warn('mmseqs_best_hits missing: falling back to the live aggregate (run app/curation/build_mmseqs_best_hits.py)')
    }
  }
  return bestHitsPresent
}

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

    // Without thresholds the answer is the same on every call, so it is read
    // from the summary table built by app/curation/build_mmseqs_best_hits.py:
    // aggregating the 9M raw hits live takes over a second, and every query on
    // this server is synchronous, so that second stalls all other requests.
    // Thresholds change which hit is best, so those requests still aggregate the
    // raw table.
    const unfiltered = pidentMin <= 0 && qcovMin <= 0
    const source = unfiltered && hasBestHits(db) ? 'mmseqs_best_hits' : 'mmseqs_hits'

    const whereClauses: string[] = ['family = ?']
    const params: unknown[] = [family]
    if (subfamily) {
      whereClauses.push('subfamily = ?')
      params.push(subfamily)
    }
    if (source === 'mmseqs_hits') {
      whereClauses.push('pident >= ?')
      params.push(pidentMin)
      whereClauses.push('qcov >= ?')
      params.push(qcovMin)
    }

    let sql = `SELECT target, MAX(pident) AS pident, MAX(qcov) AS qcov
               FROM ${source}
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
    return serverError('mmseqs-hits', err)
  }
}
