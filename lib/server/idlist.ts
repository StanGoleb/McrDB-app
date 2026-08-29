/**
 * Match a list of record identifiers without spending one bound variable each.
 *
 * A target list is matched against two columns, so binding it as placeholders
 * costs two variables per id and hits SQLite's 32,766 limit at 16,383 targets.
 * Exporting the unfiltered table means 29,687 of them, so the common case of
 * "download everything" failed with "too many SQL variables".
 *
 * Passing the list as one JSON array and expanding it with json_each costs two
 * bound variables in total, whatever the length.
 */

/** SQL fragment matching either identifier column against a JSON array. */
export const ID_LIST_CLAUSE =
  '(mcrdb_id IN (SELECT value FROM json_each(?)) ' +
  'OR src_protein_accession IN (SELECT value FROM json_each(?)))'

/** The two parameters `ID_LIST_CLAUSE` expects, in order. */
export function idListParams(ids: readonly unknown[]): [string, string] {
  const json = JSON.stringify(ids.map((v) => String(v)))
  return [json, json]
}
