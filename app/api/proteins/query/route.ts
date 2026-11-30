import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { readJsonBody, BodyTooLargeError, bodyTooLarge } from '@/lib/server/body'
import { getDb, clampPage, clampPageSize , sortableColumns, sortExpression } from '@/lib/server/db'
import { compileQuery, KNOWN_FIELDS, type Condition } from '@/lib/server/query'

function stripPidentQcov(row: any) {
  const { mcrdb_pident, mcrdb_qcov, ...rest } = row
  return rest
}

// Unified query/listing endpoint. Body:
//   { conditions: Condition[], page, pageSize, sortBy, sortDir, idsOnly? }
// Returns { items, total } (paginated) or { ids, total } when idsOnly is true
// (used by the bulk actions to act on the whole filtered set).
export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request)
    const conditions: Condition[] = Array.isArray(body.conditions) ? body.conditions : []
    const { sql: whereSql, params, unknownFields, invalidConditions } = compileQuery(conditions)
    if (invalidConditions.length > 0) {
      return NextResponse.json(
        { error: `Malformed search condition(s): ${[...new Set(invalidConditions)].join('; ')}.` },
        { status: 400 },
      )
    }
    if (unknownFields.length > 0) {
      return NextResponse.json(
        { error: `Unknown search field(s): ${[...new Set(unknownFields)].join(', ')}. Valid fields: ${[...KNOWN_FIELDS].join(', ')}.` },
        { status: 400 },
      )
    }

    const db = getDb('proteins')

    const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM proteins WHERE ${whereSql}`).get(...params)
    const total = totalRow ? Number(totalRow.cnt ?? 0) : 0

    if (body.idsOnly) {
      const rows = db.prepare(`SELECT mcrdb_id FROM proteins WHERE ${whereSql}`).all(...params) as Array<{ mcrdb_id: string }>
      return NextResponse.json({ ids: rows.map((r) => r.mcrdb_id), total })
    }

    const page = clampPage(body.page)
    const pageSize = clampPageSize(body.pageSize)
    const offset = (page - 1) * pageSize

    const sortBy = typeof body.sortBy === 'string' ? body.sortBy : null
    const sortDir = String(body.sortDir || '').toLowerCase() === 'desc' ? 'DESC' : 'ASC'

    let sql = `SELECT * FROM proteins WHERE ${whereSql}`
    if (sortBy && sortableColumns('proteins').has(sortBy)) sql += ` ORDER BY ${sortExpression(sortBy)} ${sortDir}`
    sql += ' LIMIT ? OFFSET ?'

    const rows = db.prepare(sql).all(...params, pageSize, offset)
    return NextResponse.json({ items: rows.map(stripPidentQcov), total })
  } catch (err: any) {
    if (err instanceof BodyTooLargeError) return bodyTooLarge()
    return serverError('proteins/query', err)
  }
}
