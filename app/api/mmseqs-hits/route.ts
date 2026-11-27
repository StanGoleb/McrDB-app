import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, clampLimit, type Db } from '@/lib/server/db'

// Both summary tables are produced by the curation step
// (app/curation/build_mmseqs_best_hits.py), so a database that has not been
// through it still works, just slower. Checked once per process.
const present = new Map<string, boolean>()
function hasTable(db: Db, table: string): boolean {
  let found = present.get(table)
  if (found === undefined) {
    found = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))
    present.set(table, found)
    if (!found) {
      console.warn(`${table} missing: falling back to the live aggregate (run app/curation/build_mmseqs_best_hits.py)`)
    }
  }
  return found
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

    // Aggregating the 9M raw hits live reads up to 3.9 million index entries
    // for one family, and every query on this server is synchronous, so that
    // read stalls all other requests. Both cases are therefore answered from a
    // summary table of a few tens of thousands of rows.
    //
    // Without thresholds the answer is the best hit per target, held in
    // mmseqs_best_hits. With thresholds it is read from mmseqs_hit_frontier,
    // which keeps, per target, only the hits that no other hit beats on both
    // identity and coverage: whatever the thresholds, the highest identity and
    // the highest coverage among the hits that pass them are found among those,
    // so the same aggregate over this table returns what it returns over the
    // raw hits.
    const unfiltered = pidentMin <= 0 && qcovMin <= 0
    const source = unfiltered && hasTable(db, 'mmseqs_best_hits')
      ? 'mmseqs_best_hits'
      : hasTable(db, 'mmseqs_hit_frontier')
        ? 'mmseqs_hit_frontier'
        : 'mmseqs_hits'
    const thresholded = source !== 'mmseqs_best_hits'

    const whereClauses: string[] = ['family = ?']
    const params: unknown[] = [family]
    if (subfamily) {
      whereClauses.push('subfamily = ?')
      params.push(subfamily)
    }
    if (thresholded) {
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
