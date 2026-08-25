import { getDb } from '@/lib/server/db'
import { cleanupExpired, loadTargetsToken } from '@/lib/server/targets'

function toCsv(rows: any[], columns: string[]) {
  const esc = (v: any) => {
    if (v === null || v === undefined) return ''
    const s = String(v)
    if (s.includes(',') || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g, '""') + '"'
    return s
  }
  const header = columns.join(',')
  const lines = rows.map(r => columns.map(c => esc(r[c])).join(','))
  return [header, ...lines].join('\n')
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
  const hostClause = buildValueClause('mcrdb_host_common', hosts)
  return {
    sql: hostClause.sql || '1=1',
    params: hostClause.params,
  }
}

// Faceted filters (host_group / environment / year range) — mirrors the
// listing route so an export matches what the table shows.
function buildFacetWhere(url: URL) {
  const where: string[] = []
  const params: any[] = []
  const addIn = (param: string, col: string) => {
    const raw = url.searchParams.get(param)
    if (!raw) return
    const vals = raw.split(',').map((s) => s.trim()).filter(Boolean)
    if (vals.length === 1) { where.push(`${col} = ?`); params.push(vals[0]) }
    else if (vals.length > 1) { where.push(`${col} IN (${vals.map(() => '?').join(',')})`); params.push(...vals) }
  }
  addIn('host_group', 'mcrdb_host_group')
  addIn('environment', 'mcrdb_environment')
  const ymin = Number(url.searchParams.get('year_min') || '')
  const ymax = Number(url.searchParams.get('year_max') || '')
  if (Number.isFinite(ymin) && ymin > 0) { where.push('mcrdb_collection_year >= ?'); params.push(ymin) }
  if (Number.isFinite(ymax) && ymax > 0) { where.push('mcrdb_collection_year <= ?'); params.push(ymax) }
  return { where, params }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const targetsParam = url.searchParams.get('targets')
    const tokenParam = url.searchParams.get('token')
    const columnsParam = url.searchParams.get('columns')

    const db = getDb('proteins')

    const columns = columnsParam ? columnsParam.split(',').map(s => s.trim()).filter(Boolean) : null
    const familyParam = url.searchParams.get('family')
    const subfamilyParam = url.searchParams.get('subfamily')
    const hostsParam = url.searchParams.get('host')
    const pidentMinParam = url.searchParams.get('pident_min')
    const qcovMinParam = url.searchParams.get('qcov_min')

    let rows: any[] = []

    // token-based targets handled via shared server helper

    if (tokenParam) {
      // probabilistic cleanup to avoid scanning on every request
      if (Math.random() < 0.01) void cleanupExpired()
      const tlist = await loadTargetsToken(tokenParam)
      if (tlist && tlist.length > 0) {
        const placeholders = tlist.map(() => '?').join(',')
        const stmt = db.prepare(`SELECT * FROM proteins WHERE (mcrdb_id IN (${placeholders}) OR src_protein_accession IN (${placeholders}))`)
        const fetched = stmt.all(...tlist, ...tlist)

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
        const placeholders = targets.map(() => '?').join(',')
        const stmt = db.prepare(`SELECT * FROM proteins WHERE (mcrdb_id IN (${placeholders}) OR src_protein_accession IN (${placeholders}))`)
        const fetched = stmt.all(...targets, ...targets)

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
      const pidentMin = Number(pidentMinParam || '0')
      const qcovMin = Number(qcovMinParam || '0')
      const annotatedOnly = url.searchParams.get('annotatedOnly') !== 'false'

      const families = familyParam ? familyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
      const subfamilies = subfamilyParam ? subfamilyParam.split(',').map((s) => s.trim()).filter(Boolean) : []
      const hosts = hostsParam ? hostsParam.split(',').map((s) => s.trim()).filter(Boolean) : []

      const annotatedLineage = buildLineageWhere('src_mcr', families, subfamilies)
      const closestLineage = buildLineageWhere('mcrdb_closest', families, subfamilies)
      const hostWhere = buildHostWhere(hosts)
      const facet = buildFacetWhere(url)

      if (annotatedOnly) {
        const where: string[] = [annotatedLineage.sql, hostWhere.sql, ...facet.where].filter(Boolean)
        const params: any[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params]

        if (!Number.isNaN(pidentMin) && pidentMin > 0) {
          where.push('mcrdb_closest_pident >= ?')
          params.push(pidentMin)
        }
        if (!Number.isNaN(qcovMin) && qcovMin > 0) {
          where.push('mcrdb_closest_qcov >= ?')
          params.push(qcovMin)
        }

        const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
        const stmt = db.prepare(`SELECT * FROM proteins ${whereSql}`)
        const fetched = stmt.all(...params)
        rows = fetched.map((r: any) => {
          const { mcrdb_pident, mcrdb_qcov, ...rest } = r
          return rest
        })
      } else {
        const annotatedWhere: string[] = [annotatedLineage.sql, hostWhere.sql, ...facet.where].filter(Boolean)
        const annotatedParams: any[] = [...annotatedLineage.params, ...hostWhere.params, ...facet.params]

        const closestWhere: string[] = [closestLineage.sql, hostWhere.sql, ...facet.where].filter(Boolean)
        const closestParams: any[] = [...closestLineage.params, ...hostWhere.params, ...facet.params]
        if (!Number.isNaN(pidentMin) && pidentMin > 0) {
          closestWhere.push('mcrdb_closest_pident >= ?')
          closestParams.push(pidentMin)
        }
        if (!Number.isNaN(qcovMin) && qcovMin > 0) {
          closestWhere.push('mcrdb_closest_qcov >= ?')
          closestParams.push(qcovMin)
        }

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
      // full table export (not great for large datasets)
      const stmt = db.prepare('SELECT * FROM proteins')
      const fetched = stmt.all()
      rows = fetched.map((r: any) => {
        const { mcrdb_pident, mcrdb_qcov, ...rest } = r
        return rest
      })
    }

    const cols = columns || (rows.length > 0 ? Object.keys(rows[0]) : [])
    const csv = toCsv(rows, cols)

    return new Response(csv, { status: 200, headers: { 'Content-Type': 'text/csv' } })
  } catch (err: any) {
    console.error('proteins export error', err)
    return new Response(String(err), { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))

    const db = getDb('proteins')

    const columns = Array.isArray(body.columns) ? body.columns.map((s: any) => String(s).trim()).filter(Boolean) : null

    let targets: string[] = []
    if (Array.isArray(body.targets)) targets = body.targets.map((t: any) => String(t).trim()).filter(Boolean)
    const token = typeof body.token === 'string' ? body.token : null

    // Resolve a target list (either inline or via a stored token) and fetch the
    // matching rows, matching on protein_accession OR protein_id, preserving the
    // requested order - mirrors the listing route.
    const resolveOrdered = (idList: string[]) => {
      const placeholders = idList.map(() => '?').join(',')
      const stmt = db.prepare(`SELECT * FROM proteins WHERE (mcrdb_id IN (${placeholders}) OR src_protein_accession IN (${placeholders}))`)
      const fetched = stmt.all(...idList, ...idList)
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
      const fetched = stmt.all()
      rows = fetched.map((r: any) => {
        const { mcrdb_pident, mcrdb_qcov, ...rest } = r
        return rest
      })
    }

    const cols = columns || (rows.length > 0 ? Object.keys(rows[0]) : [])
    const csv = toCsv(rows, cols)

    return new Response(csv, { status: 200, headers: { 'Content-Type': 'text/csv' } })
  } catch (err: any) {
    console.error('proteins export POST error', err)
    return new Response(String(err), { status: 500 })
  }
}
