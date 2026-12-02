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
}
const EXACT_COLUMNS: Record<string, string> = {
  // Kept so a bookmarked URL from before the field was withdrawn still resolves
  // rather than erroring; it is no longer offered anywhere in the interface.
  host_group: 'mcrdb_host_group',
  environment: 'mcrdb_environment',
  // The bacterium, split out of src_organism at curation time so it can be
  // matched exactly rather than by substring against a strain designation.
  genus: 'mcrdb_genus',
  species: 'mcrdb_species',
}
const ANY_COLUMNS = ['src_organism', 'src_strain', 'mcrdb_host_common', 'src_product_name', 'src_country', 'src_mcr_subfamily']

// A record is identified by its MCRDB id and by the protein, nucleotide and
// assembly accessions it came from; the merged source records keep the full
// lists as JSON arrays of strings.
const ACCESSION_COLUMNS = ['src_protein_accession', 'src_nucleotide_accession', 'src_assembly_accession']
const ACCESSION_LIST_COLUMNS = ['mcrdb_source_protein_accessions', 'mcrdb_source_nucleotide_accessions']

// fields offered in the UI (smart line tags + builder dropdown)
export const QUERY_FIELDS = [
  'any', 'organism', 'strain', 'genus', 'species', 'host',
  'environment', 'country', 'family', 'subfamily', 'product', 'accession', 'year',
]

// every field the compiler understands (superset of QUERY_FIELDS)
export const KNOWN_FIELDS = new Set([
  ...QUERY_FIELDS, 'id', 'closest_pident', 'closest_qcov',
])

// Every condition compiles to scans over the whole proteins table, and
// better-sqlite3 runs them on the single server thread, so one oversized
// request would stall every other visitor. These bounds are far above what the
// search line or the builder ever produce.
export const MAX_CONDITIONS = 30
const MAX_WORDS = 10
const MAX_VALUE_LEN = 300
const MAX_LIST_VALUES = 1000

// LIKE metacharacters in user input match literally (same as escapeLike in
// db.ts, which this file cannot import: it is also bundled for the browser).
function escapeLikeTerm(value: string): string {
  return value.replace(/([\\%_])/g, '\\$1')
}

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
    const ors = cols.map((c) => `LOWER(${c}) LIKE '%' || LOWER(?) || '%' ESCAPE '\\'`).join(' OR ')
    for (const _ of cols) params.push(escapeLikeTerm(w))
    return `(${ors})`
  })
  return `(${perWord.join(' AND ')})`
}

// Exact identifier match. Accessions are matched with or without their version
// suffix (NZ_MG598814 finds NZ_MG598814.1); LIKE is case-insensitive in SQLite.
function identifierMatch(term: string, params: any[], withId: boolean): string {
  const t = escapeLikeTerm(term)
  const ors: string[] = []
  if (withId) { ors.push(`mcrdb_id LIKE ? ESCAPE '\\'`); params.push(t) }
  for (const c of ACCESSION_COLUMNS) {
    ors.push(`${c} LIKE ? ESCAPE '\\' OR ${c} LIKE ? ESCAPE '\\'`)
    params.push(t, `${t}.%`)
  }
  for (const c of ACCESSION_LIST_COLUMNS) {
    ors.push(`${c} LIKE ? ESCAPE '\\' OR ${c} LIKE ? ESCAPE '\\'`)
    params.push(`%"${t}"%`, `%"${t}.%`)
  }
  return `(${ors.join(' OR ')})`
}

// Free text: every word must match a descriptive field by substring or be one
// of the record's identifiers. Identifiers are matched exactly rather than by
// substring, so a word like "mcr" does not hit every MCRDB-P... id.
function anyClause(value: string, params: any[]): string {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '1=1'
  const perWord = words.map((w) => {
    const ors = ANY_COLUMNS.map((c) => `LOWER(${c}) LIKE '%' || LOWER(?) || '%' ESCAPE '\\'`).join(' OR ')
    for (const _ of ANY_COLUMNS) params.push(escapeLikeTerm(w))
    return `(${ors} OR ${identifierMatch(w, params, true)})`
  })
  return `(${perWord.join(' AND ')})`
}

// The accession field covers every accession a record carries. 'contains'
// matches substrings (e.g. a prefix such as GCA_0322); 'is' and 'in' match
// whole accessions, version suffix optional.
function accessionClause(c: Condition, val: string, params: any[]): string {
  if (c.op === 'is' || c.op === 'in') {
    const vals = c.op === 'in' ? splitVals(val) : [val]
    return `(${vals.map((v) => identifierMatch(v, params, false)).join(' OR ')})`
  }
  const words = val.split(/\s+/).filter(Boolean)
  const perWord = words.map((w) => {
    const cols = [...ACCESSION_COLUMNS, ...ACCESSION_LIST_COLUMNS]
    for (const _ of cols) params.push(escapeLikeTerm(w))
    return `(${cols.map((col) => `${col} LIKE '%' || ? || '%' ESCAPE '\\'`).join(' OR ')})`
  })
  return `(${perWord.join(' AND ')})`
}

function compileOne(c: Condition, params: any[], unknown: string[]): string | null {
  const field = (c.field || 'any').toLowerCase()
  const val = (c.value ?? '').trim()
  let sql: string | null = null

  if (field === 'any') {
    if (!val) return null
    sql = anyClause(val, params)
  } else if (field === 'family' || field === 'subfamily') {
    if (!val) return null
    const vals = splitVals(val)
    const main = field === 'family' ? 'src_mcr_family' : 'src_mcr_subfamily'
    const clos = field === 'family' ? 'mcrdb_closest_family' : 'mcrdb_closest_subfamily'
    if (c.closest) {
      const p1: unknown[] = [], p2: unknown[] = []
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
    } else if ((c.op === 'gte' || c.op === 'lte') && Number.isFinite(a)) {
      sql = `mcrdb_collection_year ${c.op === 'lte' ? '<=' : '>='} ?`; params.push(a)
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
    const p1: unknown[] = [], p2: unknown[] = []
    const a = inClause('mcrdb_id', vals, p1), b = inClause('src_protein_accession', vals, p2)
    params.push(...p1, ...p2)
    sql = `(${a} OR ${b})`
  } else if (field === 'accession') {
    if (!val) return null
    sql = accessionClause(c, val, params)
  } else if (EXACT_COLUMNS[field]) {
    if (!val) return null
    sql = inClause(EXACT_COLUMNS[field], splitVals(val), params)
  } else if (TEXT_COLUMNS[field]) {
    if (!val) return null
    if (c.op === 'in') sql = inClause(TEXT_COLUMNS[field], splitVals(val), params)
    else if (c.op === 'is') { sql = `LOWER(${TEXT_COLUMNS[field]}) = LOWER(?)`; params.push(val) }
    else sql = likeAnd([TEXT_COLUMNS[field]], val, params)
  } else {
    unknown.push(field)
    return null
  }

  // IS NOT TRUE (not plain NOT) so rows where the column is NULL - an unknown
  // host, year, etc. - are included in the complement, matching what a user
  // means by "NOT X" in a search UI.
  if (sql && c.negate) sql = `(${sql}) IS NOT TRUE`
  return sql
}

// `unknownFields` lists condition fields the compiler does not understand.
// Callers must treat a non-empty list as an error: those conditions compile to
// nothing, so silently running the query would return the unfiltered table.
// Conditions arrive as parsed JSON, so nothing about their shape is guaranteed.
// A scalar value is accepted in whatever JSON type it came as (a year sent as a
// number is still a year) and normalised to a string; anything the compiler
// cannot read as a scalar is reported so the caller can answer 400 rather than
// throwing inside the compiler.
function normaliseCondition(c: any, invalid: string[]): Condition | null {
  if (c === null || typeof c !== 'object' || Array.isArray(c)) {
    invalid.push('condition must be an object')
    return null
  }
  if (typeof c.field !== 'string' || !c.field.trim()) {
    invalid.push('condition is missing a field name')
    return null
  }
  const scalar = (v: any, key: string): string | undefined => {
    if (v === undefined || v === null) return undefined
    if (typeof v === 'string') return v
    if (typeof v === 'number' || typeof v === 'boolean') return String(v)
    invalid.push(`${c.field}: ${key} must be a string or a number`)
    return undefined
  }
  const value = scalar(c.value, 'value')
  const value2 = scalar(c.value2, 'value2')
  const field = c.field.trim().toLowerCase()
  // id lists (a pasted set of accessions) are long by nature; they are bounded
  // by count below instead of by length.
  if (field !== 'id' && ((value?.length ?? 0) > MAX_VALUE_LEN || (value2?.length ?? 0) > MAX_VALUE_LEN)) {
    invalid.push(`${c.field}: value is longer than ${MAX_VALUE_LEN} characters`)
    return null
  }
  if (value && splitVals(value).length > MAX_LIST_VALUES) {
    invalid.push(`${c.field}: more than ${MAX_LIST_VALUES} values`)
    return null
  }
  // Only free-text matching splits into per-word LIKE scans; 'in' / 'is' do not.
  const wordMatch = field === 'any' || ((field in TEXT_COLUMNS || field === 'accession') && c.op !== 'in' && c.op !== 'is')
  if (wordMatch && value && value.trim().split(/\s+/).length > MAX_WORDS) {
    invalid.push(`${c.field}: more than ${MAX_WORDS} words`)
    return null
  }
  return { ...c, value, value2 }
}

export function compileQuery(conditions: Condition[] | undefined | null): { sql: string; params: any[]; unknownFields: string[]; invalidConditions: string[] } {
  const params: unknown[] = []
  const unknownFields: string[] = []
  const invalidConditions: string[] = []
  if (!Array.isArray(conditions) || conditions.length === 0) return { sql: '1=1', params, unknownFields, invalidConditions }
  if (conditions.length > MAX_CONDITIONS) {
    invalidConditions.push(`too many conditions (max ${MAX_CONDITIONS})`)
    return { sql: '1=1', params, unknownFields, invalidConditions }
  }
  let expr = ''
  for (const raw of conditions) {
    const c = normaliseCondition(raw, invalidConditions)
    if (!c) continue
    const part = compileOne(c, params, unknownFields)
    if (!part) continue
    if (!expr) expr = part
    else {
      const conn = c.connector === 'OR' ? 'OR' : 'AND'
      expr = `(${expr}) ${conn} (${part})`
    }
  }
  return { sql: expr || '1=1', params, unknownFields, invalidConditions }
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
  // NOTE: the bare-word alternative must not exclude any leading letters - the
  // AND/OR/NOT alternatives are tried first, so words like "Australia" or
  // "Ovis" are only reached here when they are not a bare connector.
  const re = /\[([A-Za-z_]+)\]\s*([^[]+?)(?=(\[[A-Za-z_]+\])|\bAND\b|\bOR\b|\bNOT\b|$)|([A-Za-z_]+):("[^"]+"|\S+)|\bAND\b|\bOR\b|\bNOT\b|([^[\s][^[]*?)(?=(\[[A-Za-z_]+\])|\bAND\b|\bOR\b|\bNOT\b|$)/g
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
