// Unified query compiler for the proteins table.
//
// A query is a flat list of conditions joined left-to-right by per-condition
// connectors (AND/OR), mirroring NCBI's Advanced builder. The smart search
// line, the visual builder AND the filter panel all compile to this shape, so
// filtering + field-scoped/free-text search share one parameterized WHERE.

export type Connector = 'AND' | 'OR'
export type CondOp = 'contains' | 'is' | 'in' | 'range' | 'gte' | 'lte'

export type Condition = {
  field: string
  op?: CondOp
  value?: string
  value2?: string
  connector?: Connector // how to combine with the PREVIOUS condition (default AND)
  closest?: boolean     // family/subfamily: also match the closest-homolog call
  negate?: boolean
}

const TEXT_COLUMNS: Record<string, string> = {
  organism: 'src_organism',
  strain: 'src_strain',
  host: 'mcrdb_host_common',
  product: 'src_product_name',
  country: 'src_country',
  accession: 'src_protein_accession',
}
const EXACT_COLUMNS: Record<string, string> = {
  host_group: 'mcrdb_host_group',
  environment: 'mcrdb_environment',
}
const ANY_COLUMNS = ['src_organism', 'src_strain', 'mcrdb_host_common', 'src_product_name', 'src_country', 'src_mcr_subfamily']

// fields offered in the UI (smart line tags + builder dropdown)
export const QUERY_FIELDS = [
  'any', 'organism', 'strain', 'host', 'host_group', 'environment',
  'country', 'family', 'subfamily', 'product', 'accession', 'year',
]

function splitVals(v: string): string[] {
  return v.split(',').map((x) => x.trim()).filter(Boolean)
}

function inClause(col: string, vals: string[], params: any[]): string {
  if (vals.length === 1) { params.push(vals[0]); return `${col} = ?` }
  params.push(...vals)
  return `${col} IN (${vals.map(() => '?').join(',')})`
}

function likeAnd(cols: string[], value: string, params: any[]): string {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '1=1'
  const perWord = words.map((w) => {
    const ors = cols.map((c) => `LOWER(${c}) LIKE '%' || LOWER(?) || '%'`).join(' OR ')
    for (const _ of cols) params.push(w)
    return `(${ors})`
  })
  return `(${perWord.join(' AND ')})`
}

function compileOne(c: Condition, params: any[]): string | null {
  const field = (c.field || 'any').toLowerCase()
  const val = (c.value ?? '').trim()
  let sql: string | null = null

  if (field === 'any') {
    if (!val) return null
    sql = likeAnd(ANY_COLUMNS, val, params)
  } else if (field === 'family' || field === 'subfamily') {
    if (!val) return null
    const vals = splitVals(val)
    const main = field === 'family' ? 'src_mcr_family' : 'src_mcr_subfamily'
    const clos = field === 'family' ? 'mcrdb_closest_family' : 'mcrdb_closest_subfamily'
    if (c.closest) {
      const p1: any[] = [], p2: any[] = []
      const a = inClause(main, vals, p1), b = inClause(clos, vals, p2)
      params.push(...p1, ...p2)
      sql = `(${a} OR ${b})`
    } else {
      sql = inClause(main, vals, params)
    }
  } else if (field === 'year') {
    const a = Number(c.value), b = Number(c.value2)
    if (c.op === 'range' && Number.isFinite(a) && Number.isFinite(b)) {
      sql = `mcrdb_collection_year BETWEEN ? AND ?`; params.push(Math.min(a, b), Math.max(a, b))
    } else if (Number.isFinite(a)) { sql = `mcrdb_collection_year = ?`; params.push(a) }
    else return null
  } else if (field === 'closest_pident' || field === 'closest_qcov') {
    const n = Number(c.value)
    if (!Number.isFinite(n)) return null
    const col = field === 'closest_pident' ? 'mcrdb_closest_pident' : 'mcrdb_closest_qcov'
    const cmp = c.op === 'lte' ? '<=' : '>='
    sql = `${col} ${cmp} ?`; params.push(n)
  } else if (field === 'id') {
    if (!val) return null
    const vals = splitVals(val)
    const p1: any[] = [], p2: any[] = []
    const a = inClause('mcrdb_id', vals, p1), b = inClause('src_protein_accession', vals, p2)
    params.push(...p1, ...p2)
    sql = `(${a} OR ${b})`
  } else if (EXACT_COLUMNS[field]) {
    if (!val) return null
    sql = inClause(EXACT_COLUMNS[field], splitVals(val), params)
  } else if (TEXT_COLUMNS[field]) {
    if (!val) return null
    if (c.op === 'is') { sql = `LOWER(${TEXT_COLUMNS[field]}) = LOWER(?)`; params.push(val) }
    else sql = likeAnd([TEXT_COLUMNS[field]], val, params)
  } else {
    return null
  }

  if (sql && c.negate) sql = `NOT (${sql})`
  return sql
}

export function compileQuery(conditions: Condition[] | undefined | null): { sql: string; params: any[] } {
  const params: any[] = []
  if (!Array.isArray(conditions) || conditions.length === 0) return { sql: '1=1', params }
  let expr = ''
  for (const c of conditions) {
    const part = compileOne(c, params)
    if (!part) continue
    if (!expr) expr = part
    else {
      const conn = c.connector === 'OR' ? 'OR' : 'AND'
      expr = `(${expr}) ${conn} (${part})`
    }
  }
  return { sql: expr || '1=1', params }
}

// Parse a "smart" search line into conditions.
//   [Field] value | field:value -> scoped term; bare words -> 'any';
//   AND/OR -> connector; NOT before a term negates it (also AND NOT / OR NOT).
export function parseSmartQuery(input: string): Condition[] {
  const s = (input || '').trim()
  if (!s) return []
  const conds: Condition[] = []
  let nextConn: Connector = 'AND'
  let nextNeg = false
  const re = /\[([A-Za-z_]+)\]\s*([^[]+?)(?=(\[[A-Za-z_]+\])|\bAND\b|\bOR\b|\bNOT\b|$)|([A-Za-z_]+):("[^"]+"|\S+)|\bAND\b|\bOR\b|\bNOT\b|([^[\sAO][^[]*?)(?=(\[[A-Za-z_]+\])|\bAND\b|\bOR\b|\bNOT\b|$)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s)) !== null) {
    if (m[0] === 'AND') { nextConn = 'AND'; continue }
    if (m[0] === 'OR') { nextConn = 'OR'; continue }
    if (m[0] === 'NOT') { nextNeg = true; continue }
    let field = 'any'
    let value = ''
    if (m[1]) { field = m[1].toLowerCase(); value = (m[2] || '').trim() }
    else if (m[4]) { field = m[4].toLowerCase(); value = (m[5] || '').replace(/^"|"$/g, '').trim() }
    else if (m[6]) { field = 'any'; value = m[6].trim() }
    if (!value) continue
    conds.push({ field, value, connector: conds.length ? nextConn : undefined, negate: nextNeg || undefined })
    nextConn = 'AND'; nextNeg = false
  }
  return conds
}
