import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { ID_LIST_CLAUSE, idListParams } from '@/lib/server/idlist'
import { getDb, withGenomes, clampPage, clampPageSize , sortableColumns } from '@/lib/server/db'
import { buildFacetWhere, buildThresholdWhere } from '@/lib/server/facets'
import { cleanupExpired, saveTargetsToken, loadTargetsToken, DIRECT_LIMIT, MAX_TARGETS } from '@/lib/server/targets'

function stripPidentQcov(row: any) {
  // drop the internal mmseqs query-vs-target metrics from list output
  const { mcrdb_pident, mcrdb_qcov, ...rest } = row
  return rest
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
  const params: any[] = []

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
    const targetsParam = url.searchParams.get('targets')
    const tokenParam = url.searchParams.get('token')

    if (targetsParam) {
      return NextResponse.json({ error: 'Use POST /api/proteins for target-based requests' }, { status: 400 })
    }

    const db = withGenomes('proteins')

    // token-based flow: targets were stored server-side
    if (tokenParam) {
      if (Math.random() < 0.01) void cleanupExpired()
      const targets = await loadTargetsToken(tokenParam)
      if (!targets || targets.length === 0) {
        return NextResponse.json({ error: 'token not found or expired' }, { status: 404 })
      }

      const hostsParam = url.searchParams.get('host')
      const hosts = hostsParam ? hostsParam.split(',').map(s => s.trim()).filter(Boolean) : []
      const offset = (page - 1) * pageSize
      const sortBy = url.searchParams.get('sortBy')
      const sortDir = url.searchParams.get('sortDir') === 'desc' ? 'DESC' : 'ASC'
      const allowedSortColumns = sortableColumns('proteins')

      // Build WHERE for targets (match the stable mcrdb_id or any source accession)
      const whereClauses: string[] = []
      const params: any[] = []
      whereClauses.push(ID_LIST_CLAUSE)
      params.push(...idListParams(targets))
      if (hosts.length > 0) {
        const hostPh = hosts.map(() => '?').join(',')
        whereClauses.push(`mcrdb_host_common IN (${hostPh})`)
        params.push(...hosts)
      }

      const whereSql = `WHERE ${whereClauses.join(' AND ')}`

      if (sortBy && allowedSortColumns.has(sortBy)) {
        const totalStmt = db.prepare(`SELECT COUNT(*) as cnt FROM proteins ${whereSql}`)
        const totalRow = totalStmt.get(...params)
        const total = totalRow ? totalRow.cnt : 0

        const sql = `SELECT * FROM proteins ${whereSql} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`
        const rows = db.prepare(sql).all(...params, pageSize, offset)
        const items = rows.map(stripPidentQcov)
        if (targets.length > DIRECT_LIMIT) {
          // the targets came from tokenParam, hand the same token back instead
          // of writing a fresh copy of the target list on every page
          return NextResponse.json({ token: tokenParam, items, total })
        }
        return NextResponse.json({ items, total })
      }

      // preserve requested order by mapping rows to both accession and id
      const rows = db.prepare(`SELECT * FROM proteins ${whereSql}`).all(...params)
      const map = new Map<string, any[]>()
      for (const r of rows) {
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

      const out: any[] = []
      for (const t of targets) {
        const key = String(t)
        const list = map.get(key) || []
        for (const item of list) out.push(item)
      }

      // total must reflect the actual matched rows (after host filtering and
      // the fact that one target can match several rows), not the count of
      // requested target strings.
      return NextResponse.json({ items: out.slice(offset, offset + pageSize), total: out.length })
    }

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
        const params: any[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

        const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
        const totalStmt = db.prepare(`SELECT COUNT(*) as cnt FROM proteins ${whereSql}`)
        const totalRow = totalStmt.get(...params)
        const total = totalRow ? totalRow.cnt : 0

        let sql = `SELECT * FROM proteins ${whereSql}`
        if (sortBy && allowedSortColumns.has(sortBy)) {
          sql += ` ORDER BY ${sortBy} ${sortDir}`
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
      const annotatedParams: any[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

      const closestWhere: string[] = [closestLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
      const closestParams: any[] = [...closestLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

      const annotatedSql = `SELECT * FROM proteins WHERE ${annotatedWhere.join(' AND ')}`
      const closestSql = `SELECT * FROM proteins WHERE ${closestWhere.join(' AND ')}`
      const unionSql = `${annotatedSql} UNION ${closestSql}`

      const totalRow = db.prepare(`SELECT COUNT(*) as cnt FROM (${unionSql})`).get(...annotatedParams, ...closestParams)
      const total = totalRow ? totalRow.cnt : 0

      let sql = `SELECT * FROM (${unionSql})`
      if (sortBy && allowedSortColumns.has(sortBy)) {
        sql += ` ORDER BY ${sortBy} ${sortDir}`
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
    const params: any[] = [...facet.params, ...threshold.params]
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
      sql += ` ORDER BY ${sortBy} ${sortDir}`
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

    const token = typeof body.token === 'string' ? body.token : null

    // If no targets and no token, return empty result quickly
    if (!token && (!targets || targets.length === 0)) {
      return NextResponse.json({ items: [], total: 0 })
    }

    // simple safety limit to avoid extremely large requests
    if (targets && targets.length > MAX_TARGETS) {
      return NextResponse.json({ error: `too many targets (max ${MAX_TARGETS})` }, { status: 413 })
    }

    // Optional host filter applied consistently to every target/token path.
    const hostClause = hosts.length > 0 ? ` AND mcrdb_host_common IN (${hosts.map(() => '?').join(',')})` : ''

    const rowsOrdered: any[] = []

    if (token) {
      const tlist = await loadTargetsToken(token)
      if (tlist && tlist.length > 0) {
        const stmt = db.prepare(`SELECT * FROM proteins WHERE ${ID_LIST_CLAUSE}${hostClause}`)
        const fetched = stmt.all(...idListParams(tlist), ...hosts)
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
        for (const t of tlist) {
          const key = String(t)
          const list = map.get(key) || []
          for (const item of list) rowsOrdered.push(item)
        }
      }
    } else if (targets && targets.length > 0) {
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
      const params: any[] = []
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
      const sql = `SELECT * FROM proteins ${whereSql} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`
      const pageOffset = (page - 1) * pageSize
      const rowsPage = db.prepare(sql).all(...params, pageSize, pageOffset)
      const items = rowsPage.map(stripPidentQcov)
      if (targets.length > DIRECT_LIMIT) {
        const tokenSaved = await saveTargetsToken(targets)
        return NextResponse.json({ token: tokenSaved, items, total })
      }
      return NextResponse.json({ items, total })
    }

    // total reflects the actual matched rows (host filter + multi-matches),
    // and works for the token path where `targets` is empty.
    const total = rowsOrdered.length
    const offset = (page - 1) * pageSize
    // Large target sets are paginated server-side and a token is handed back so
    // the client can fetch further pages; small sets are returned in full and
    // paginated client-side (direct mode).
    if (targets && targets.length > DIRECT_LIMIT) {
      const paged = rowsOrdered.slice(offset, offset + pageSize)
      const tokenSaved = await saveTargetsToken(targets)
      return NextResponse.json({ token: tokenSaved, items: paged, total })
    }

    return NextResponse.json({ items: rowsOrdered, total })
  } catch (err: any) {
    return serverError('proteins', err)
  }
}

