import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'

// Shared, lazily-opened read-only SQLite connections.
//
// better-sqlite3 is fully synchronous, so within Node's single-threaded event
// loop queries against one connection are serialized — a cached connection per
// database file is both safe and recommended. Opening a brand new connection on
// every request (the old pattern) re-parses the file header and any journal on
// each call and leaks a handle whenever an error is thrown before close().
// These connections are intentionally never closed; they live for the lifetime
// of the server process.

export type DbName = 'proteins' | 'genomes' | 'mmseqs_index'

// Directory holding the SQLite databases. Configurable via MCRDB_DATA_DIR so the
// data can live outside the repo / outside `public/` — e.g. a read-only volume
// mounted into the Docker container at /data. Falls back to the in-repo
// `public/data/api` for local development.
const DATA_DIR = process.env.MCRDB_DATA_DIR
  ? path.resolve(process.env.MCRDB_DATA_DIR)
  : path.resolve(process.cwd(), 'public', 'data', 'api')

const cache = new Map<DbName, any>()

export function getDb(name: DbName): any {
  const existing = cache.get(name)
  if (existing && existing.open) return existing

  const dbPath = path.join(DATA_DIR, `${name}.sqlite`)
  if (!fs.existsSync(dbPath)) throw new Error(`${name}.sqlite not found (looked in ${DATA_DIR})`)

  const db = new Database(dbPath, { readonly: true, fileMustExist: true })
  db.pragma('busy_timeout = 5000')
  cache.set(name, db)
  return db
}

// Location and replicon type are properties of the contig and live in the genome
// database, while the table being filtered is the protein one. Attaching lets a
// single statement span both instead of round-tripping a list of accessions
// through JavaScript. Attached once per connection, on first use.
const attached = new Set<DbName>()

export function withGenomes(name: DbName = 'proteins'): any {
  const db = getDb(name)
  if (!attached.has(name)) {
    const genomesPath = path.join(DATA_DIR, 'genomes.sqlite')
    if (!fs.existsSync(genomesPath)) throw new Error(`genomes.sqlite not found (looked in ${DATA_DIR})`)
    db.exec(`ATTACH DATABASE '${genomesPath.replace(/'/g, "''")}' AS gen`)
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
