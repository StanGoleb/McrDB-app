import Database from 'better-sqlite3'

// better-sqlite3 is published with `export =`, so the instance type is reached
// through the constructor rather than as a named export.
//
// The types come from @types/better-sqlite3, whose newest release (9.6) trails
// the library (12.5). The surface used here, prepare / get / all / iterate /
// exec / pragma, has not changed across that gap.
export type Db = InstanceType<typeof Database>
import path from 'path'
import fs from 'fs'

// Shared, lazily-opened read-only SQLite connections.
//
// better-sqlite3 is fully synchronous, so within Node's single-threaded event
// loop queries against one connection are serialized - a cached connection per
// database file is both safe and recommended. Opening a brand new connection on
// every request (the old pattern) re-parses the file header and any journal on
// each call and leaks a handle whenever an error is thrown before close().
// These connections are intentionally never closed; they live for the lifetime
// of the server process.

export type DbName = 'proteins' | 'genomes' | 'mmseqs_index'

// Directory holding the SQLite databases. Configurable via MCRDB_DATA_DIR so the
// data can live outside the repo / outside `public/` - e.g. a read-only volume
// mounted into the Docker container at /data. Falls back to the in-repo
// `public/data/api` for local development.
const DATA_DIR = process.env.MCRDB_DATA_DIR
  ? path.resolve(process.env.MCRDB_DATA_DIR)
  : path.resolve(process.cwd(), 'public', 'data', 'api')

// Held on globalThis rather than in a module variable: Next bundles the pages
// and the API routes separately, each bundle gets its own copy of this module,
// and a module-level map opened every database once per bundle.
const shared = globalThis as unknown as { __mcrdbConnections?: Map<DbName, Db> }
const cache = (shared.__mcrdbConnections ??= new Map<DbName, Db>())

// Databases small enough to be read whole into memory when first opened.
//
// proteins.sqlite is 80 MB and nearly every page of the site filters, counts or
// searches it. Read from disk, such a query touches most of the file page by
// page, and its speed is then the speed of random reads on whatever storage the
// file happens to sit on. Held in memory it does not depend on the storage at
// all: one sequential read at startup, and every later query is served from RAM
// that the kernel cannot evict the way it evicts cached file pages.
const IN_MEMORY: ReadonlySet<DbName> = new Set<DbName>(['proteins'])
const MMAP_BYTES = 2 * 1024 * 1024 * 1024

export function getDb(name: DbName): Db {
  const existing = cache.get(name)
  if (existing && existing.open) return existing

  const dbPath = path.join(DATA_DIR, `${name}.sqlite`)
  if (!fs.existsSync(dbPath)) throw new Error(`${name}.sqlite not found (looked in ${DATA_DIR})`)

  const db = IN_MEMORY.has(name)
    ? new Database(fs.readFileSync(dbPath), { readonly: true })
    : new Database(dbPath, { readonly: true, fileMustExist: true })
  db.pragma('busy_timeout = 5000')
  // Sorts and DISTINCTs spill to temp storage; keep it in RAM rather than in
  // files under the read-only container's /tmp (deep sorted pages ~30% faster).
  db.pragma('temp_store = MEMORY')
  // The multi-GB files are read-only, so memory-mapping them is safe and saves
  // a copy per page read (contig lookups roughly 2x faster when cache is warm).
  if (!IN_MEMORY.has(name)) db.pragma(`mmap_size = ${MMAP_BYTES}`)
  instrument(db, name)
  cache.set(name, db)
  return db
}

// Slow-query log.
//
// Every query runs synchronously on the single event loop, so one bad plan stops
// the whole server rather than just its own request. That failure mode is
// invisible from the outside: the process keeps running and writes nothing. Any
// statement that takes longer than this is written to the log with its SQL, so a
// missing index shows up as a log line instead of as an unexplained hang.
const SLOW_QUERY_MS = Number(process.env.MCRDB_SLOW_QUERY_MS || 1000)

function instrument(db: any, name: DbName) {
  const prepare = db.prepare.bind(db)
  db.prepare = (sql: string) => {
    const stmt = prepare(sql)
    for (const method of ['all', 'get', 'run'] as const) {
      const original = stmt[method]
      if (typeof original !== 'function') continue
      stmt[method] = function (...args: any[]) {
        const started = Date.now()
        try {
          return original.apply(this, args)
        } finally {
          const ms = Date.now() - started
          if (ms >= SLOW_QUERY_MS) {
            console.warn(`slow query ${ms}ms on ${name}: ${sql.replace(/\s+/g, ' ').slice(0, 300)}`)
          }
        }
      }
    }
    return stmt
  }
}

// Location and replicon type are properties of the contig and live in the genome
// database, while the table being filtered is the protein one. Attaching lets a
// single statement span both instead of round-tripping a list of accessions
// through JavaScript. Attached once per connection, on first use.
// Shared for the same reason as the connections: a second bundle must not
// attach the genome database to a connection that already has it.
const sharedAttached = globalThis as unknown as { __mcrdbAttached?: Set<DbName> }
const attached = (sharedAttached.__mcrdbAttached ??= new Set<DbName>())

export function withGenomes(name: DbName = 'proteins'): Db {
  const db = getDb(name)
  if (!attached.has(name)) {
    const genomesPath = path.join(DATA_DIR, 'genomes.sqlite')
    if (!fs.existsSync(genomesPath)) throw new Error(`genomes.sqlite not found (looked in ${DATA_DIR})`)
    db.exec(`ATTACH DATABASE '${genomesPath.replace(/'/g, "''")}' AS gen`)
    db.pragma(`gen.mmap_size = ${MMAP_BYTES}`)
    attached.add(name)
  }
  return db
}

// --- request parameter sanitisers -----------------------------------------

// Upper bound keeps page*pageSize inside SQLite's integer range; an offset past
// the data just returns an empty page.
export function clampPage(value: unknown, max = 1_000_000): number {
  const n = Number(value)
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), max) : 1
}

export function clampPageSize(value: unknown, def = 20, max = 200): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), max) : def
}

// Returns a sane positive integer LIMIT, or null when no/invalid limit given.
export function clampLimit(value: unknown, max = 100000): number | null {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(Math.floor(n), max)
}

// Escapes LIKE metacharacters in user input so a literal % or _ (accessions
// contain underscores) matches itself. Use with: LIKE ? ESCAPE '\'
export function escapeLike(value: string): string {
  return value.replace(/([\\%_])/g, '\\$1')
}

// --- functional annotation --------------------------------------------------

// eggNOG lives in its own file, under data/eggnog/, because it is 2.3 GB of
// annotation for genes that are mostly not mcr: keeping it out of genomes.sqlite
// keeps the file the application always needs small. It is attached on demand
// and is optional, so a deployment without it still works and simply shows no
// functional annotation.
const EGGNOG_PATH = path.join(DATA_DIR, 'eggnog', 'eggnog_mcr.sqlite')
const eggnogAttached = new Set<DbName>()

export function hasEggnog(): boolean {
  return fs.existsSync(EGGNOG_PATH)
}

/** Attaches eggNOG as `egg` on this connection. Returns false when absent. */
export function withEggnog(name: DbName = 'genomes'): boolean {
  if (!hasEggnog()) return false
  if (eggnogAttached.has(name)) return true
  const db = getDb(name)
  db.exec(`ATTACH DATABASE '${EGGNOG_PATH.replace(/'/g, "''")}' AS egg`)
  eggnogAttached.add(name)
  return true
}

// --- sortable columns -------------------------------------------------------

// The table offers every returned column as sortable, so the set of columns the
// server accepts in ORDER BY is read from the schema rather than hand-listed:
// a hand-written allowlist drifts as soon as a column is added, and the header
// then looks clickable while the sort is silently dropped. Names come from
// SQLite itself, never from the request, and membership is still checked before
// the name reaches the SQL.
// Columns the listing returns that are computed rather than stored. Every
// returned column is offered as sortable in the table, so one that the schema
// does not know would look clickable and do nothing. Each maps to the SQL that
// reproduces it; the annotation status orders from the most complete source
// annotation to the least, which is more useful than alphabetical.
const NAMED = "src_mcr_family NOT IN ('missing','') AND src_mcr_family IS NOT NULL AND src_mcr_subfamily NOT IN ('missing','') AND src_mcr_subfamily IS NOT NULL"
const HAS_FAMILY = "src_mcr_family NOT IN ('missing','') AND src_mcr_family IS NOT NULL"
const SAYS_MCR = "LOWER(COALESCE(src_product_name,'')) LIKE '%mcr%'"

export const DERIVED_SORT: Record<string, string> = {
  mcrdb_annotation_status: `CASE WHEN ${NAMED} THEN 0 WHEN ${HAS_FAMILY} THEN 1 WHEN ${SAYS_MCR} THEN 2 ELSE 3 END`,
  mcrdb_annotation_label: `CASE WHEN ${NAMED} THEN src_mcr_subfamily
                                WHEN ${HAS_FAMILY} THEN src_mcr_family || '.?'
                                WHEN ${SAYS_MCR} THEN 'mcr-?' ELSE 'mcr?' END`,
}

const sortableCache = new Map<string, Set<string>>()

/** The SQL to order by for a column name that has already been allowlisted. */
export function sortExpression(column: string): string {
  return DERIVED_SORT[column] ?? column
}

export function sortableColumns(table: string, name: DbName = 'proteins'): Set<string> {
  const key = `${name}.${table}`
  let set = sortableCache.get(key)
  if (!set) {
    const rows = getDb(name).prepare(`PRAGMA table_info(${table})`).all()
    set = new Set(rows.map((c: any) => String(c.name)))
    if (table === 'proteins') for (const k of Object.keys(DERIVED_SORT)) set.add(k)
    sortableCache.set(key, set)
  }
  return set
}
