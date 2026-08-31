import { NextResponse } from 'next/server'
import { annotationStatus, annotationLabel } from '@/lib/annotation'
import { serverError } from '@/lib/server/errors'
import { ID_LIST_CLAUSE, idListParams } from '@/lib/server/idlist'
import { getDb, withGenomes, clampPage, clampPageSize , sortableColumns, sortExpression } from '@/lib/server/db'
import { buildFacetWhere, buildThresholdWhere } from '@/lib/server/facets'
import { DIRECT_LIMIT, MAX_TARGETS } from '@/lib/server/targets'

/**
 * Adds the annotation status and its label to a row on the way out.
 *
 * Derived rather than stored, so it can never drift from the columns it is
 * computed from, and so the four states are defined in one place.
 */
function withAnnotation(row: any) {
  return { ...row, mcrdb_annotation_status: annotationStatus(row), mcrdb_annotation_label: annotationLabel(row) }
}

function stripPidentQcov(row: any) {
  // drop the internal mmseqs query-vs-target metrics from list output
  const { mcrdb_pident, mcrdb_qcov, ...rest } = row
  return withAnnotation(rest)
}

function buildValueClause(column: string, values: string[]) {
  if (values.length === 1) {
    return { sql: `${column} = ?`, params: [values[0]] }
  }

  if (values.length > 1) {
    const placeholders = values.map(() => '?').join(',')
    return { sql: `${column} IN (${placeholders})`, params: values.slice() }
  }

  return { sql: '', params: [] as any[] }
}

function buildLineageWhere(prefix: 'src_mcr' | 'mcrdb_closest', families: string[], subfamilies: string[]) {
  const clauses: string[] = []
  const params: unknown[] = []

  const familyClause = buildValueClause(`${prefix}_family`, families)
  if (familyClause.sql) {
    clauses.push(familyClause.sql)
    params.push(...familyClause.params)
  }

  const subfamilyClause = buildValueClause(`${prefix}_subfamily`, subfamilies)
  if (subfamilyClause.sql) {
    clauses.push(subfamilyClause.sql)
    params.push(...subfamilyClause.params)
  }

  return {
    sql: clauses.length > 0 ? clauses.join(' AND ') : '1=1',
    params,
  }
}

function buildHostWhere(hosts: string[]) {
  // filter on the normalized host facet, not the messy raw src_host
  const hostClause = buildValueClause('mcrdb_host_common', hosts)
  return {
    sql: hostClause.sql || '1=1',
    params: hostClause.params,
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const page = clampPage(url.searchParams.get('page'))
    const pageSize = clampPageSize(url.searchParams.get('pageSize'))
    // A target list can be long, so it is sent in a POST body rather than a
    // query string.
    if (url.searchParams.get('targets')) {
      return NextResponse.json({ error: 'Use POST /api/proteins for target-based requests' }, { status: 400 })
    }

    const db = withGenomes('proteins')

    // Server-side lineage listing when family or subfamily filters are provided.
    const familyParam = url.searchParams.get('family')
    const subfamilyParam = url.searchParams.get('subfamily')
    if (familyParam || subfamilyParam) {
      const hostsParam = url.searchParams.get('host')
      const annotatedOnly = url.searchParams.get('annotatedOnly') !== 'false'

      const families = familyParam ? familyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
      const subfamilies = subfamilyParam ? subfamilyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
      const hosts = hostsParam ? hostsParam.split(',').map((s) => s.trim()).filter(Boolean) : []

      const annotatedLineage = buildLineageWhere('src_mcr', families, subfamilies)
      const closestLineage = buildLineageWhere('mcrdb_closest', families, subfamilies)
      const hostWhere = buildHostWhere(hosts)

      const sortBy = url.searchParams.get('sortBy')
      const sortDir = url.searchParams.get('sortDir') === 'desc' ? 'DESC' : 'ASC'
      const allowedSortColumns = sortableColumns('proteins')
      const offset = (page - 1) * pageSize

      const facet = buildFacetWhere(url)
      if (annotatedOnly) {
        const threshold = buildThresholdWhere(url)
        const where: string[] = [annotatedLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
        const params: unknown[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

        const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
        const totalStmt = db.prepare(`SELECT COUNT(*) as cnt FROM proteins ${whereSql}`)
        const totalRow = totalStmt.get(...params)
        const total = totalRow ? totalRow.cnt : 0

        let sql = `SELECT * FROM proteins ${whereSql}`
        if (sortBy && allowedSortColumns.has(sortBy)) {
          sql += ` ORDER BY ${sortExpression(sortBy)} ${sortDir}`
        }
        sql += ' LIMIT ? OFFSET ?'

        const rows = db.prepare(sql).all(...params, pageSize, offset)
        const items = rows.map(stripPidentQcov)

        return NextResponse.json({ items, total })
      }

      // The faceted filters and the identity thresholds apply to both halves of
      // the union. The threshold tests mcrdb_closest_pident, which every row
      // carries whether or not it also has a source annotation, so exempting the
      // annotated half would return rows below the requested minimum.
      const threshold = buildThresholdWhere(url)

      const annotatedWhere: string[] = [annotatedLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
      const annotatedParams: unknown[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

      const closestWhere: string[] = [closestLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
      const closestParams: unknown[] = [...closestLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

      const annotatedSql = `SELECT * FROM proteins WHERE ${annotatedWhere.join(' AND ')}`
      const closestSql = `SELECT * FROM proteins WHERE ${closestWhere.join(' AND ')}`
      const unionSql = `${annotatedSql} UNION ${closestSql}`

      const totalRow = db.prepare(`SELECT COUNT(*) as cnt FROM (${unionSql})`).get(...annotatedParams, ...closestParams)
      const total = totalRow ? totalRow.cnt : 0

      let sql = `SELECT * FROM (${unionSql})`
      if (sortBy && allowedSortColumns.has(sortBy)) {
        sql += ` ORDER BY ${sortExpression(sortBy)} ${sortDir}`
      }
      sql += ' LIMIT ? OFFSET ?'

      const rows = db.prepare(sql).all(...annotatedParams, ...closestParams, pageSize, offset)
      const items = rows.map(stripPidentQcov)

      return NextResponse.json({ items, total })
    }

    // Default paginated listing (with optional facet filters: host, host_group,
    // environment, year range - no family/subfamily selected).
    const hostsParam = url.searchParams.get('host')
    const hosts = hostsParam ? hostsParam.split(',').map((s) => s.trim()).filter(Boolean) : []
    const facet = buildFacetWhere(url)
    const threshold = buildThresholdWhere(url)
    const where: string[] = [...facet.where, ...threshold.where]
    const params: unknown[] = [...facet.params, ...threshold.params]
    if (hosts.length > 0) {
      where.push(`mcrdb_host_common IN (${hosts.map(() => '?').join(',')})`)
      params.push(...hosts)
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''

    const totalRow = db.prepare(`SELECT COUNT(*) as cnt FROM proteins ${whereSql}`).get(...params)
    const total = totalRow ? totalRow.cnt : 0
    const offset = (page - 1) * pageSize

    const sortBy = url.searchParams.get('sortBy')
    const sortDir = url.searchParams.get('sortDir') === 'desc' ? 'DESC' : 'ASC'
    const allowedSortColumns = sortableColumns('proteins')

    let sql = `SELECT * FROM proteins ${whereSql}`
    if (sortBy && allowedSortColumns.has(sortBy)) {
      sql += ` ORDER BY ${sortExpression(sortBy)} ${sortDir}`
    }
    sql += ' LIMIT ? OFFSET ?'

    const stmt = db.prepare(sql)
    const rows = stmt.all(...params, pageSize, offset)
    const items = rows.map(stripPidentQcov)

    return NextResponse.json({ items, total })
  } catch (err: any) {
    return serverError('proteins', err)
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const page = clampPage(body.page)
    const pageSize = clampPageSize(body.pageSize)

    const db = withGenomes('proteins')

    // Normalize targets from array or comma string
    let targets: string[] = []
    if (Array.isArray(body.targets)) targets = body.targets.map((t: any) => String(t).trim()).filter(Boolean)
    else if (typeof body.targets === 'string' && body.targets.length) targets = body.targets.split(',').map((s: string) => s.trim()).filter(Boolean)

    const hosts: string[] = Array.isArray(body.host)
      ? body.host.map((h: any) => String(h).trim()).filter(Boolean)
      : (body.host ? String(body.host).split(',').map((s: string) => s.trim()).filter(Boolean) : [])

    if (!targets || targets.length === 0) {
      return NextResponse.json({ items: [], total: 0 })
    }

    // simple safety limit to avoid extremely large requests
    if (targets && targets.length > MAX_TARGETS) {
      return NextResponse.json({ error: `too many targets (max ${MAX_TARGETS})` }, { status: 413 })
    }

    // Optional host filter, applied the same way on every target path.
    const hostClause = hosts.length > 0 ? ` AND mcrdb_host_common IN (${hosts.map(() => '?').join(',')})` : ''

    const rowsOrdered: unknown[] = []

    if (targets.length > 0) {
      const stmt = db.prepare(`SELECT * FROM proteins WHERE ${ID_LIST_CLAUSE}${hostClause}`)
      const fetched = stmt.all(...idListParams(targets), ...hosts)
      const map = new Map<string, any[]>()
      for (const r of fetched) {
        const acc = r.src_protein_accession != null ? String(r.src_protein_accession) : null
        const pid = r.mcrdb_id != null ? String(r.mcrdb_id) : null
        const rest = stripPidentQcov(r)
        if (acc) {
          const list = map.get(acc) || []
          list.push(rest)
          map.set(acc, list)
        }
        if (pid) {
          const list = map.get(pid) || []
          list.push(rest)
          map.set(pid, list)
        }
      }
      for (const t of targets) {
        const key = String(t)
        const list = map.get(key) || []
        for (const item of list) rowsOrdered.push(item)
      }
    }

    // if sort requested for POST with targets, honor it via SQL path
    const sortBy = typeof body.sortBy === 'string' ? body.sortBy : null
    const sortDir = String(body.sortDir || '').toLowerCase() === 'desc' ? 'DESC' : 'ASC'
    const allowedSortColumns = sortableColumns('proteins')

    if (sortBy && allowedSortColumns.has(sortBy) && targets && targets.length > 0) {
      // Build base WHERE and params for the provided ids/accessions
      const whereClauses: string[] = []
      const params: unknown[] = []
      whereClauses.push(ID_LIST_CLAUSE)
      params.push(...idListParams(targets))
      if (hosts.length > 0) {
        const hostPh = hosts.map(() => '?').join(',')
        whereClauses.push(`mcrdb_host_common IN (${hostPh})`)
        params.push(...hosts)
      }
      const whereSql = `WHERE ${whereClauses.join(' AND ')}`
      const totalStmt = db.prepare(`SELECT COUNT(*) as cnt FROM proteins ${whereSql}`)
      const totalRow = totalStmt.get(...params)
      const total = totalRow ? totalRow.cnt : 0
      const sql = `SELECT * FROM proteins ${whereSql} ORDER BY ${sortExpression(sortBy)} ${sortDir} LIMIT ? OFFSET ?`
      const pageOffset = (page - 1) * pageSize
      const rowsPage = db.prepare(sql).all(...params, pageSize, pageOffset)
      const items = rowsPage.map(stripPidentQcov)
      return NextResponse.json({ items, total })
    }

    // total reflects the rows actually matched: the host filter and the fact
    // that one target can match several rows both move it away from the number
    // of target strings asked for.
    const total = rowsOrdered.length

    // A large target set is paged here; a small one goes back whole and the
    // client pages through it without another round trip.
    if (targets.length > DIRECT_LIMIT) {
      const offset = (page - 1) * pageSize
      return NextResponse.json({ items: rowsOrdered.slice(offset, offset + pageSize), total })
    }

    return NextResponse.json({ items: rowsOrdered, total })
  } catch (err: any) {
    return serverError('proteins', err)
  }
}

