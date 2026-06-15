import * as React from "react"
import { ColumnSelector } from "./ColumnSelector"
import DataTable from "./DataTable"

const BASE_COLUMN_ORDER = [
  "protein_id",
  "protein_accession",
  "query_accession",
  "nucleotide_accession",
  "assembly_accession",
  "product_name",
  "mcr_family",
  "mcr_subfamily",
  "closest_family",
  "closest_subfamily",
  "closest_pident",
  "closest_qcov",
  "organism",
  "strain",
  "geo_loc_name",
  "country",
  "lat_lon",
  "collection_date",
  "isolation_source",
  "host",
  "annotated_environment",
  "plasmid",
  "note",
  "db_xref",
  "submitter_seqid",
  "mol_type",
  "protein_sequence",
  "query_sequence",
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

  const insertAfter = Math.max(base.indexOf("closest_qcov"), base.indexOf("closest_pident"))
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
      // No explicit selection -> default to all ordered columns (existing behavior).
      next = orderedColumns.slice()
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
