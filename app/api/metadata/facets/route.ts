import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, withGenomes } from '@/lib/server/db'
import {
  buildFacetWhere,
  buildThresholdWhere,
  buildLineageWhere,
  buildHostWhere,
  listParam,
} from '@/lib/server/facets'

/**
 * Values and counts for the faceted filters, plus the collection-year range.
 *
 * The counts obey whatever is already filtered, so the number beside a value is
 * the number of records picking it would actually return, not its total in the
 * database. Each facet is counted with its own filter left out (see the `skip`
 * argument): counting a facet under its own selection would show the chosen
 * value's total and zero everywhere else, and the list could never be widened.
 *
 * Being filter-aware makes this route depend on the request, so it is no longer
 * cacheable and no longer a fixed cost; it is five GROUP BYs over 29,687 rows,
 * which is milliseconds.
 */

type Row = { value: string; count: number }

/** Alphabetical, case-insensitively, the way a reader scans a list for a name. */
const byName = (a: Row, b: Row) => a.value.localeCompare(b.value, 'en', { sensitivity: 'base' })

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    // The facet clause reaches into the genome database for location and
    // replicon, so the connection needs gen attached even when counting genera.
    const db = withGenomes('proteins')

    const families = listParam(url, 'family')
    const subfamilies = listParam(url, 'subfamily')
    const hosts = listParam(url, 'host')
    const annotatedOnly = url.searchParams.get('annotatedOnly') !== 'false'

    // Lineage is the one filter with two spellings: with the source-annotation
    // switch off, a family matches our own closest call as well. The listing
    // expresses that as a UNION of two queries; a count only needs the OR.
    const lineage = (() => {
      const annotated = buildLineageWhere('src_mcr', families, subfamilies)
      if (annotatedOnly) return annotated
      const closest = buildLineageWhere('mcrdb_closest', families, subfamilies)
      return {
        sql: `((${annotated.sql}) OR (${closest.sql}))`,
        params: [...annotated.params, ...closest.params],
      }
    })()

    const host = buildHostWhere(hosts)
    const threshold = buildThresholdWhere(url)

    /** Counts for one facet, under every filter except its own. */
    const facet = (column: string, skip: string, extra = ''): Row[] => {
      const scoped = buildFacetWhere(url, skip)
      const where = [
        `${column} IS NOT NULL AND TRIM(${column}) <> ''`,
        extra,
        skip === 'family' ? '' : lineage.sql,
        skip === 'host' ? '' : host.sql,
        ...scoped.where,
        ...threshold.where,
      ].filter(Boolean)
      const params = [
        ...(skip === 'family' ? [] : lineage.params),
        ...(skip === 'host' ? [] : host.params),
        ...scoped.params,
        ...threshold.params,
      ]
      return db
        .prepare(
          `SELECT ${column} AS value, COUNT(*) AS count FROM proteins
           WHERE ${where.join(' AND ')} GROUP BY ${column}`,
        )
        .all(...params) as Row[]
    }

    const environments = facet('mcrdb_environment', 'environment').sort(byName)
    // The bacterium itself. src_organism carries the strain designation, so it
    // is split into genus and binomial at build time; those are what the filters
    // use, and the raw string stays available as a column.
    const genera = facet('mcrdb_genus', 'genus').sort(byName)
    const species = facet('mcrdb_species', 'species').sort(byName)
    const countries = facet('src_country', 'country').sort(byName)
    // The curated common name (pig, chicken, human), the column the host
    // filter matches on.
    const hostValues = facet('mcrdb_host_common', 'host').sort(byName)

    // Location and replicon are properties of the contig, not of the protein
    // record, so they are counted over contigs rather than over records and are
    // left as resource totals: a per-record count of them would mean a join per
    // value, and the two are read as "what kinds of replicon exist here".
    const genomes = getDb('genomes')
    const locations = genomes
      .prepare(
        `SELECT genomad_classification AS value, COUNT(*) AS count
         FROM contigs WHERE has_mcr = 1 AND genomad_classification IN ('plasmid','chromosome','virus')
         GROUP BY genomad_classification`,
      )
      .all() as Row[]

    const repliconRows = genomes
      .prepare(
        `SELECT mob_rep_type AS raw, COUNT(*) AS count FROM contigs
         WHERE has_mcr = 1 AND mob_rep_type IS NOT NULL AND TRIM(mob_rep_type) <> ''
         GROUP BY mob_rep_type`,
      )
      .all() as Array<{ raw: string; count: number }>
    // A contig can be typed with several replicons at once, and MOB-suite's own
    // internal cluster ids are not replicon names, so split and drop those.
    const repliconCounts = new Map<string, number>()
    for (const r of repliconRows) {
      for (const part of String(r.raw).split(',')) {
        const name = part.trim()
        if (!name || name.toLowerCase().startsWith('rep_cluster')) continue
        repliconCounts.set(name, (repliconCounts.get(name) ?? 0) + r.count)
      }
    }
    const replicons = [...repliconCounts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort(byName)

    const yr = db
      .prepare(
        `SELECT MIN(mcrdb_collection_year) AS min, MAX(mcrdb_collection_year) AS max
         FROM proteins WHERE mcrdb_collection_year IS NOT NULL`,
      )
      .get() as { min: number | null; max: number | null }

    return NextResponse.json({
      environments,
      genera,
      species,
      countries,
      hosts: hostValues,
      locations: locations.sort(byName),
      replicons,
      year_min: yr?.min ?? null,
      year_max: yr?.max ?? null,
    })
  } catch (err: any) {
    return serverError('metadata/facets', err)
  }
}
