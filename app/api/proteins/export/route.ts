import { withGenomes } from '@/lib/server/db'
import { csvResponse } from '@/lib/server/csv'
import { serverError } from '@/lib/server/errors'
import { ID_LIST_CLAUSE, idListParams } from '@/lib/server/idlist'
import { buildFacetWhere, buildThresholdWhere } from '@/lib/server/facets'
import { cleanupExpired, loadTargetsToken } from '@/lib/server/targets'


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
  const hostClause = buildValueClause('mcrdb_host_common', hosts)
  return {
    sql: hostClause.sql || '1=1',
    params: hostClause.params,
  }
}

// Column names in table order. Used as the header when a filter matches nothing,
// so an empty result still downloads as a readable CSV rather than a blank file.
function tableColumns(db: any): string[] {
  return db.prepare('PRAGMA table_info(proteins)')
    .all()
    .map((c: any) => String(c.name))
    .filter((n: string) => n !== 'mcrdb_pident' && n !== 'mcrdb_qcov')
}

// A requested column list is intersected with the real columns, so a caller can
// choose and order the columns but cannot invent a header or ask for one of the
// internal match metrics that the listing strips.
function chooseColumns(db: any, requested: string[] | null): string[] {
  const available = tableColumns(db)
  if (!requested || requested.length === 0) return available
  const allowed = new Set(available)
  const picked = requested.filter((c) => allowed.has(c))
  return picked.length > 0 ? picked : available
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const targetsParam = url.searchParams.get('targets')
    const tokenParam = url.searchParams.get('token')
    const columnsParam = url.searchParams.get('columns')

    const db = withGenomes('proteins')

    const columns = columnsParam ? columnsParam.split(',').map(s => s.trim()).filter(Boolean) : null
    const familyParam = url.searchParams.get('family')
    const subfamilyParam = url.searchParams.get('subfamily')
    const hostsParam = url.searchParams.get('host')

    let rows: any[] = []

    // token-based targets handled via shared server helper

    if (tokenParam) {
      // probabilistic cleanup to avoid scanning on every request
      if (Math.random() < 0.01) void cleanupExpired()
      const tlist = await loadTargetsToken(tokenParam)
      if (tlist && tlist.length > 0) {
        const stmt = db.prepare(`SELECT * FROM proteins WHERE ${ID_LIST_CLAUSE}`)
        const fetched = stmt.all(...idListParams(tlist))

        const map = new Map<string, any[]>()
        for (const r of fetched) {
          const acc = r.src_protein_accession != null ? String(r.src_protein_accession) : null
          const pid = r.mcrdb_id != null ? String(r.mcrdb_id) : null
          const { mcrdb_pident, mcrdb_qcov, ...rest } = r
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
          for (const item of list) rows.push(item)
        }
      }
    } else if (targetsParam) {
      const targets = targetsParam.split(',').map(s => s.trim()).filter(Boolean)
      if (targets.length > 0) {
        const stmt = db.prepare(`SELECT * FROM proteins WHERE ${ID_LIST_CLAUSE}`)
        const fetched = stmt.all(...idListParams(targets))

        // Build map and preserve order of requested targets (support id or accession)
        const map = new Map<string, any[]>()
        for (const r of fetched) {
          const acc = r.src_protein_accession != null ? String(r.src_protein_accession) : null
          const pid = r.mcrdb_id != null ? String(r.mcrdb_id) : null
          const { mcrdb_pident, mcrdb_qcov, ...rest } = r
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
          for (const item of list) rows.push(item)
        }
      }
    } else if (familyParam || subfamilyParam) {
      const annotatedOnly = url.searchParams.get('annotatedOnly') !== 'false'

      const families = familyParam ? familyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
      const subfamilies = subfamilyParam ? subfamilyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
      const hosts = hostsParam ? hostsParam.split(',').map((s) => s.trim()).filter(Boolean) : []

      const annotatedLineage = buildLineageWhere('src_mcr', families, subfamilies)
      const closestLineage = buildLineageWhere('mcrdb_closest', families, subfamilies)
      const hostWhere = buildHostWhere(hosts)
      const facet = buildFacetWhere(url)

      if (annotatedOnly) {
        const threshold = buildThresholdWhere(url)
        const where: string[] = [annotatedLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
        const params: any[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

        const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
        const stmt = db.prepare(`SELECT * FROM proteins ${whereSql}`)
        const fetched = stmt.all(...params)
        rows = fetched.map((r: any) => {
          const { mcrdb_pident, mcrdb_qcov, ...rest } = r
          return rest
        })
      } else {
        // Both halves take the thresholds, matching the listing route.
        const threshold = buildThresholdWhere(url)

        const annotatedWhere: string[] = [annotatedLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
        const annotatedParams: any[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

        const closestWhere: string[] = [closestLineage.sql, hostWhere.sql, ...facet.where, ...threshold.where].filter(Boolean)
        const closestParams: any[] = [...closestLineage.params, ...hostWhere.params, ...facet.params, ...threshold.params]

        const annotatedSql = `SELECT * FROM proteins WHERE ${annotatedWhere.join(' AND ')}`
        const closestSql = `SELECT * FROM proteins WHERE ${closestWhere.join(' AND ')}`
        const stmt = db.prepare(`${annotatedSql} UNION ${closestSql}`)
        const fetched = stmt.all(...annotatedParams, ...closestParams)
        rows = fetched.map((r: any) => {
          const { mcrdb_pident, mcrdb_qcov, ...rest } = r
          return rest
        })
      }

    } else {
      // No family or subfamily selected, so there is no lineage distinction to
      // draw: apply the host and faceted filters exactly as the listing route's
      // default branch does, so the file matches the table it came from. With no
      // filters at all this is still a full-table export.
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
      // This is the branch that can return the whole table, so rows are pulled
      // one at a time and written straight to the response instead of being
      // collected into an array first.
      const stmt = db.prepare(`SELECT * FROM proteins ${whereSql}`)
      const cols = chooseColumns(db, columns)
      return csvResponse(stmt.iterate(...params) as Iterable<any>, cols)
    }

    const cols = chooseColumns(db, columns)
    return csvResponse(rows, cols)
  } catch (err: any) {
    return serverError('proteins/export', err)
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))

    const db = withGenomes('proteins')

    const columns = Array.isArray(body.columns) ? body.columns.map((s: any) => String(s).trim()).filter(Boolean) : null

    let targets: string[] = []
    if (Array.isArray(body.targets)) targets = body.targets.map((t: any) => String(t).trim()).filter(Boolean)
    const token = typeof body.token === 'string' ? body.token : null

    // Resolve a target list (either inline or via a stored token) and fetch the
    // matching rows, matching on protein_accession OR protein_id, preserving the
    // requested order - mirrors the listing route.
    const resolveOrdered = (idList: string[]) => {
      const stmt = db.prepare(`SELECT * FROM proteins WHERE ${ID_LIST_CLAUSE}`)
      const fetched = stmt.all(...idListParams(idList))
      const map = new Map<string, any[]>()
      for (const r of fetched) {
        const acc = r.src_protein_accession != null ? String(r.src_protein_accession) : null
        const pid = r.mcrdb_id != null ? String(r.mcrdb_id) : null
        const { mcrdb_pident, mcrdb_qcov, ...rest } = r
        if (acc) { const list = map.get(acc) || []; list.push(rest); map.set(acc, list) }
        if (pid) { const list = map.get(pid) || []; list.push(rest); map.set(pid, list) }
      }
      const ordered: any[] = []
      for (const t of idList) {
        const list = map.get(String(t)) || []
        for (const item of list) ordered.push(item)
      }
      return ordered
    }

    let rows: any[] = []
    if (token) {
      const tlist = await loadTargetsToken(token)
      if (tlist && tlist.length > 0) rows = resolveOrdered(tlist)
    } else if (targets && targets.length > 0) {
      rows = resolveOrdered(targets)
    } else {
      const stmt = db.prepare('SELECT * FROM proteins')
      const cols = chooseColumns(db, columns)
      return csvResponse(stmt.iterate() as Iterable<any>, cols)
    }

    const cols = chooseColumns(db, columns)

    return csvResponse(rows, cols)
  } catch (err: any) {
    return serverError('proteins/export', err)
  }
}
