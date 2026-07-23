import * as React from "react"
import { ColumnSelector } from "./ColumnSelector"
import DataTable from "./DataTable"

// Ordered by provenance: MCRDB (ours) → source (NCBI) → tool → cross-refs → sequences.
const BASE_COLUMN_ORDER = [
  // --- MCRDB: identity & classification ---
  // (src_mcr_* are parsed from the NCBI product_name header, but kept up front as
  //  the headline classification; closest_* are ours from MMseqs.)
  "mcrdb_id",
  "src_mcr_family",
  "src_mcr_subfamily",
  "mcrdb_closest_family",
  "mcrdb_closest_subfamily",
  "mcrdb_closest_pident",
  "mcrdb_closest_qcov",
  // --- MCRDB: normalized metadata ---
  "mcrdb_environment",
  "mcrdb_host_group",
  "mcrdb_host_common",
  "mcrdb_host_scientific",
  "mcrdb_collection_year",
  "mcrdb_collection_date_iso",
  "mcrdb_query_accession",
  // --- MCRDB: genomic context (other resistance genes co-located with the mcr,
  //     counted from the genome scan: ARG = antibiotic, MRG = metal) ---
  "mcrdb_other_arg_contig",
  "mcrdb_other_mrg_contig",
  "mcrdb_other_arg_assembly",
  "mcrdb_other_mrg_assembly",
  // --- source (raw NCBI) ---
  "src_protein_accession",
  "src_nucleotide_accession",
  "src_assembly_accession",
  "src_product_name",
  "src_organism",
  "src_strain",
  "src_geo_loc_name",
  "src_country",
  "src_lat_lon",
  "src_collection_date",
  "src_isolation_source",
  "src_host",
  "src_plasmid",
  "src_note",
  "src_db_xref",
  "src_submitter_seqid",
  "src_mol_type",
  // --- cross-refs & sequences ---
  "mcrdb_source_protein_accessions",
  "mcrdb_source_nucleotide_accessions",
  "mcrdb_source_dbs",
  "src_protein_sequence",
  "mcrdb_query_sequence",
]

// Columns shown BY DEFAULT (curated, lean). Everything else stays available in
// the column selector. ===> EDIT THIS LIST to change the default table view. <===
// Any present MMseqs similarity columns (mcr-*_pident/qcov) are added automatically.
const DEFAULT_COLUMNS = [
  "mcrdb_id",
  "src_mcr_family",
  "src_mcr_subfamily",
  "mcrdb_closest_subfamily",
  "mcrdb_closest_pident",
  "src_organism",
  "src_strain",
  "mcrdb_host_common",
  "mcrdb_environment",
  "src_country",
  "mcrdb_collection_year",
  "src_protein_accession",
  "src_assembly_accession",
  "mcrdb_other_arg_contig",
  "mcrdb_other_mrg_contig",
  "mcrdb_other_arg_assembly",
  "mcrdb_other_mrg_assembly",
]

function orderColumns(cols: string[]) {
  // mmseqs: tylko dynamiczne kolumny mcr-*, NIE closest_*.
  // (wcześniej regex łapał też closest_pident/closest_qcov)
  const isMmseqs = (c: string) => /^mcr-.*_(pident|qcov)$/i.test(c)

  const mmseqs = cols.filter(isMmseqs)
  const remaining = cols.filter((c) => !isMmseqs(c))

  const base: string[] = []
  const remainingSet = new Set(remaining)
  for (const c of BASE_COLUMN_ORDER) {
    if (remainingSet.has(c)) base.push(c)
  }

  const unknown = remaining.filter((c) => !BASE_COLUMN_ORDER.includes(c)).sort((a, b) => a.localeCompare(b))

  const mmseqsSorted = mmseqs.slice().sort((a, b) => {
    const ap = /_pident$/i.test(a)
    const bp = /_pident$/i.test(b)
    if (ap !== bp) return ap ? -1 : 1
    return a.localeCompare(b)
  })

  const insertAfter = Math.max(base.indexOf("mcrdb_closest_qcov"), base.indexOf("mcrdb_closest_pident"))
  if (mmseqsSorted.length === 0) {
    return [...base, ...unknown]
  }

  if (insertAfter < 0) {
    return [...base, ...mmseqsSorted, ...unknown]
  }

  return [...base.slice(0, insertAfter + 1), ...mmseqsSorted, ...base.slice(insertAfter + 1), ...unknown]
}

export function TableWithColumnSelector({ data, total, pageIndex, pageSize, onPaginationChangeAction, showColumnSelectorOnly = false, selectedColumns, setSelectedColumns, sorting, onSortingChange, onSelectionChange }: any) {
  const allColumns = React.useMemo(() => {
    // When there is no data yet (initial load), default to the full BASE_COLUMN_ORDER
    // so the column selector starts with all columns selected rather than just `protein_id`.
    if (data.length === 0) return BASE_COLUMN_ORDER.slice()
    return Object.keys(data[0])
  }, [data])

  const orderedColumns = React.useMemo(() => orderColumns(allColumns), [allColumns.join(",")])

  React.useEffect(() => {
    const selected = Array.isArray(selectedColumns) ? selectedColumns : []

    const cleaned = selected.filter((c: string) => orderedColumns.includes(c))

    // Detect mmseqs dynamic columns present in the ordered list.
    const mmseqsRegex = /^mcr-.*_(pident|qcov)$/i
    const mmseqsInOrdered = orderedColumns.filter((c: string) => mmseqsRegex.test(c))

    // If the user currently has the full BASE_COLUMN_ORDER selected (the initial default),
    // we treat that as the default and add any mmseqs dynamic columns that appear later.
    const isFullBaseDefault =
      Array.isArray(selectedColumns) &&
      selectedColumns.length === BASE_COLUMN_ORDER.length &&
      selectedColumns.every((c: string) => BASE_COLUMN_ORDER.includes(c))

    let next: string[]
    if (cleaned.length === 0) {
      // No explicit selection -> show the curated DEFAULT_COLUMNS (in canonical
      // order) plus any present MMseqs similarity columns. The rest stay in the
      // column selector. Fall back to all columns only if the curated set somehow
      // matches nothing in the data.
      const def = orderedColumns.filter((c: string) => DEFAULT_COLUMNS.includes(c) || mmseqsRegex.test(c))
      next = def.length > 0 ? def : orderedColumns.slice()
    } else if (isFullBaseDefault && mmseqsInOrdered.length > 0) {
      // Previously had the full BASE_COLUMN_ORDER selected; add mmseqs while preserving order.
      const mmseqsSet = new Set(mmseqsInOrdered)
      next = orderedColumns.filter((c: string) => cleaned.includes(c) || mmseqsSet.has(c))
    } else {
      next = cleaned
    }

    if (next.join(",") !== selected.join(",")) {
      setSelectedColumns(next)
    }
  }, [orderedColumns.join(",")])

  // Determine visible columns based on selectedColumns, preserving the orderedColumns order.
  const visibleColumns = React.useMemo(() => {
    const sel = Array.isArray(selectedColumns) && selectedColumns.length > 0 ? selectedColumns : orderedColumns
    const selSet = new Set(sel)
    return orderedColumns.filter((c) => selSet.has(c))
  }, [orderedColumns.join(","), Array.isArray(selectedColumns) ? selectedColumns.join(",") : selectedColumns])

  if (showColumnSelectorOnly) {
    return (
      <ColumnSelector
        allColumns={orderedColumns}
        selected={selectedColumns}
        onChange={setSelectedColumns}
      />
    )
  }

  return (
    <DataTable
      data={data}
      visibleColumns={visibleColumns}
      total={total}
      pageIndex={pageIndex}
      pageSize={pageSize}
      onPaginationChangeAction={onPaginationChangeAction}
      sorting={sorting}
      onSortingChange={onSortingChange}
      onSelectionChange={onSelectionChange}
    />
  )
}
