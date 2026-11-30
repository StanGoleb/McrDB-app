/**
 * Faceted filters shared by the listing and the export.
 *
 * Both routes must apply exactly the same predicates, otherwise a downloaded
 * CSV does not match the table it was downloaded from. Keeping one builder here
 * is what guarantees that; the two routes previously each had their own copy and
 * they drifted apart.
 *
 * Filters on the protein row itself are plain column tests. Location and
 * replicon describe the contig instead, so they become existence tests against
 * the attached genome database: a record is kept when any contig it links to
 * matches. Callers must therefore open the connection with withGenomes().
 */

import { escapeLike } from './db'

// Matching a protein to its contig.
//
// src_nucleotide_accession carries a version suffix that contigs.nuc_core never
// has, so that is always stripped. The RefSeq prefix is the awkward part:
// nuc_core has it stripped on 64% of rows and kept on the other 36%, so neither
// form alone finds every contig. Stripping only, which is what this did, matched
// 24,711 of 29,687 records and made every location and replicon filter
// undercount: the chromosome filter returned 3,465 records where 5,556 qualify.
// Both forms are therefore tried. The comparison is an existence test, so a
// contig present under both spellings is still counted once.
const VERSIONLESS = "SUBSTR(src_nucleotide_accession, 1, CASE WHEN INSTR(src_nucleotide_accession, '.') > 0 THEN INSTR(src_nucleotide_accession, '.') - 1 ELSE LENGTH(src_nucleotide_accession) END)"
const NUC_CORE = "REPLACE(REPLACE(REPLACE(src_nucleotide_accession,'NZ_',''),'NC_',''),'NG_','')"
const BARE = `SUBSTR(${NUC_CORE}, 1, CASE WHEN INSTR(${NUC_CORE}, '.') > 0 THEN INSTR(${NUC_CORE}, '.') - 1 ELSE LENGTH(${NUC_CORE}) END)`

/** Matches contigs.nuc_core whichever spelling the row uses. */
const MATCHES_CONTIG = `c.nuc_core IN (${BARE}, ${VERSIONLESS})`

/**
 * `skip` leaves one filter out of the clause.
 *
 * A facet count is read while its own filter is on screen, and a count that
 * obeyed that filter would show the selected value's own total and zero for
 * every other value, so the list could never be widened. Leaving that one
 * parameter out is what lets a reader see "Salmonella (312)" while Escherichia
 * is ticked. Every other filter still applies, which is the point: the number
 * beside a value is what picking it would actually return.
 */
export function buildFacetWhere(url: URL, skip?: string): { where: string[]; params: any[] } {
  const where: string[] = []
  const params: unknown[] = []

  const list = (param: string) =>
    param === skip ? [] : (url.searchParams.get(param) || '').split(',').map((s) => s.trim()).filter(Boolean)

  const addIn = (param: string, col: string) => {
    const vals = list(param)
    if (vals.length === 1) { where.push(`${col} = ?`); params.push(vals[0]) }
    else if (vals.length > 1) { where.push(`${col} IN (${vals.map(() => '?').join(',')})`); params.push(...vals) }
  }

  addIn('host_group', 'mcrdb_host_group')
  addIn('environment', 'mcrdb_environment')
  addIn('genus', 'mcrdb_genus')
  addIn('species', 'mcrdb_species')
  addIn('country', 'src_country')

  const locations = list('location')
  if (locations.length) {
    where.push(`EXISTS (SELECT 1 FROM gen.contigs c WHERE ${MATCHES_CONTIG}
                        AND c.genomad_classification IN (${locations.map(() => '?').join(',')}))`)
    params.push(...locations)
  }

  const replicons = list('replicon')
  if (replicons.length) {
    // mob_rep_type holds a comma-separated list, so match the name as a member of it
    const clause = replicons.map(() => `(',' || REPLACE(c.mob_rep_type, ', ', ',') || ',') LIKE ? ESCAPE '\\'`).join(' OR ')
    where.push(`EXISTS (SELECT 1 FROM gen.contigs c WHERE ${MATCHES_CONTIG} AND (${clause}))`)
    params.push(...replicons.map((r) => `%,${escapeLike(r)},%`))
  }

  // Annotation status. The four states are a property of the source columns, so
  // they translate into predicates on those columns rather than needing a stored
  // one. "unnamed" and "candidate" both have no family; they differ only in
  // whether the product string calls the protein mcr at all.
  const statuses = list('annotation')
  if (statuses.length) {
    const parts: string[] = []
    const named = "src_mcr_family NOT IN ('missing','') AND src_mcr_family IS NOT NULL AND src_mcr_subfamily NOT IN ('missing','') AND src_mcr_subfamily IS NOT NULL"
    const familyOnly = "src_mcr_family NOT IN ('missing','') AND src_mcr_family IS NOT NULL AND (src_mcr_subfamily IN ('missing','') OR src_mcr_subfamily IS NULL)"
    const noFamily = "(src_mcr_family IN ('missing','') OR src_mcr_family IS NULL)"
    const saysMcr = "LOWER(COALESCE(src_product_name,'')) LIKE '%mcr%'"
    if (statuses.includes('named')) parts.push(`(${named})`)
    if (statuses.includes('family')) parts.push(`(${familyOnly})`)
    if (statuses.includes('unnamed')) parts.push(`(${noFamily} AND ${saysMcr})`)
    if (statuses.includes('candidate')) parts.push(`(${noFamily} AND NOT ${saysMcr})`)
    if (parts.length) where.push(`(${parts.join(' OR ')})`)
  }

  const ymin = skip === 'year' ? NaN : Number(url.searchParams.get('year_min') || '')
  const ymax = skip === 'year' ? NaN : Number(url.searchParams.get('year_max') || '')
  if (Number.isFinite(ymin) && ymin > 0) { where.push('mcrdb_collection_year >= ?'); params.push(ymin) }
  if (Number.isFinite(ymax) && ymax > 0) { where.push('mcrdb_collection_year <= ?'); params.push(ymax) }

  return { where, params }
}

/**
 * Minimum identity and coverage of the closest-match assignment.
 *
 * Applies to every row when no lineage is selected. Where the query is split
 * into an annotated half and a closest-match half, only the closest-match half
 * takes it: the annotated half comes from the source annotation, not from a
 * match, so a match threshold has nothing to say about it.
 */
export function buildThresholdWhere(url: URL): { where: string[]; params: any[] } {
  const where: string[] = []
  const params: unknown[] = []
  const pidentMin = Number(url.searchParams.get('pident_min') || '0')
  const qcovMin = Number(url.searchParams.get('qcov_min') || '0')
  if (Number.isFinite(pidentMin) && pidentMin > 0) { where.push('mcrdb_closest_pident >= ?'); params.push(pidentMin) }
  if (Number.isFinite(qcovMin) && qcovMin > 0) { where.push('mcrdb_closest_qcov >= ?'); params.push(qcovMin) }
  return { where, params }
}

// --- lineage and host, shared with the listing ------------------------------
//
// These lived in the listing route while only the listing needed them. The
// facet counts need exactly the same predicates, for the same reason the facet
// clause is shared: a count that filtered differently from the table would
// promise a number of rows the table then did not show.

function buildValueClause(column: string, values: string[]) {
  if (values.length === 1) return { sql: `${column} = ?`, params: [values[0]] }
  if (values.length > 1) {
    return { sql: `${column} IN (${values.map(() => '?').join(',')})`, params: values.slice() }
  }
  return { sql: '', params: [] as any[] }
}

/** Family and subfamily, read from either the source annotation or our own call. */
export function buildLineageWhere(
  prefix: 'src_mcr' | 'mcrdb_closest',
  families: string[],
  subfamilies: string[],
) {
  const clauses: string[] = []
  const params: unknown[] = []
  for (const [column, values] of [[`${prefix}_family`, families], [`${prefix}_subfamily`, subfamilies]] as const) {
    const clause = buildValueClause(column, values as string[])
    if (clause.sql) { clauses.push(clause.sql); params.push(...clause.params) }
  }
  return { sql: clauses.length ? clauses.join(' AND ') : '1=1', params }
}

/** Host, from the curated common name rather than the raw src_host string. */
export function buildHostWhere(hosts: string[]) {
  const clause = buildValueClause('mcrdb_host_common', hosts)
  return { sql: clause.sql || '1=1', params: clause.params }
}

/** Comma-separated query parameter as a list of values. */
export function listParam(url: URL, param: string): string[] {
  return (url.searchParams.get(param) || '').split(',').map((s) => s.trim()).filter(Boolean)
}
