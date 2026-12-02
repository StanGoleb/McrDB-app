"use client"

import * as React from "react"
import { ExternalLink } from '@/components/ui/external-link'
import Link from "next/link"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type Updater,
  getSortedRowModel,
  type SortingState,
} from "@tanstack/react-table"

import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

// Thin, muted sort indicator shared by sortable headers.
function SortIcon({ state }: { state: false | "asc" | "desc" }) {
  if (state === "asc") return <ChevronUp className="size-3.5 shrink-0 text-foreground/70" />
  if (state === "desc") return <ChevronDown className="size-3.5 shrink-0 text-foreground/70" />
  return <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground/40" />
}

// Pagination controls, rendered both above and below the table.
function PaginationBar({ pageIndex, pageSize, pageCount, total, onChange }: {
  pageIndex: number
  pageSize: number
  pageCount: number
  total: number
  onChange: (p: { pageIndex: number; pageSize: number }) => void
}) {
  const canPrev = pageIndex > 0
  const canNext = pageIndex < pageCount - 1
  const nav = "inline-flex h-8 w-8 items-center justify-center rounded border bg-background hover:bg-muted disabled:opacity-40 disabled:pointer-events-none transition-colors"
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 py-2 text-sm">
      <div className="text-muted-foreground flex-1 tabular-nums">
        Page {pageIndex + 1} of {pageCount} ({total.toLocaleString()} rows)
      </div>
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">Rows per page</span>
        <select
          className="h-8 rounded border bg-background px-2 text-sm"
          value={pageSize}
          onChange={(e) => onChange({ pageIndex: 0, pageSize: Number(e.target.value) })}
        >
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className={nav} title="First page" aria-label="First page" disabled={!canPrev} onClick={() => onChange({ pageIndex: 0, pageSize })}><ChevronsLeft className="size-4" /></button>
        <button type="button" className={nav} title="Previous page" aria-label="Previous page" disabled={!canPrev} onClick={() => onChange({ pageIndex: Math.max(0, pageIndex - 1), pageSize })}><ChevronLeft className="size-4" /></button>
        <button type="button" className={nav} title="Next page" aria-label="Next page" disabled={!canNext} onClick={() => onChange({ pageIndex: Math.min(pageCount - 1, pageIndex + 1), pageSize })}><ChevronRight className="size-4" /></button>
        <button type="button" className={nav} title="Last page" aria-label="Last page" disabled={!canNext} onClick={() => onChange({ pageIndex: pageCount - 1, pageSize })}><ChevronsRight className="size-4" /></button>
      </div>
    </div>
  )
}

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100]

export default function DataTable({ data, visibleColumns, total, pageIndex, pageSize, onPaginationChangeAction, sorting: sortingProp, onSortingChange, onSelectionChange, selectionResetKey }: { data: any[]; visibleColumns?: string[]; total: number; pageIndex: number; pageSize: number; onPaginationChangeAction: (updater: Updater<{ pageIndex: number; pageSize: number }>) => void; sorting?: SortingState; onSortingChange?: (s: SortingState) => void; onSelectionChange?: (selectedTargets: string[]) => void; selectionResetKey?: string }) {
  const [internalSorting, setInternalSorting] = React.useState<SortingState>([])
  const [rowSelection, setRowSelection] = React.useState<Record<string, boolean>>({})

  // Selection is keyed by mcrdb_id, so it survives paging through one result set
  // on purpose. It must not survive a change to the result set itself: rows the
  // user can no longer see would stay selected and silently join the next bulk
  // download. The parent bumps this key whenever the query changes.
  React.useEffect(() => {
    setRowSelection({})
  }, [selectionResetKey])
  const sorting = sortingProp ?? internalSorting
  const setSorting = (updaterOrValue: Updater<SortingState>) => {
    if (typeof onSortingChange === 'function') {
      // Normalize updater form: if function, call with current sorting to produce new value
      const newVal = typeof updaterOrValue === 'function' ? (updaterOrValue as any)(sorting) : updaterOrValue
      onSortingChange(newVal as SortingState)
    } else {
      setInternalSorting(updaterOrValue as any)
    }
  }

  const columns = React.useMemo<ColumnDef<any>[]>(() => {
    const keys = (visibleColumns && visibleColumns.length > 0) ? visibleColumns : (data.length > 0 ? Object.keys(data[0]) : [])
    const cols = keys.map(k => {
      if (k === 'src_protein_sequence' || k === 'mcrdb_query_sequence') {
        return {
          accessorKey: k,
          header: k,
          cell: (info: any) => {
            const val = info.getValue() as string
            if (!val) return ''
            return val.length > 25 ? val.slice(0, 25) + '…' : val
          },
          enableSorting: true,
        }
      }
      // mcrdb_id is the stable, unique key -> internal protein detail page.
      if (k === 'mcrdb_id') {
        return {
          accessorKey: k,
          header: k,
          cell: (info: any) => {
            const val = info.getValue() as string
            if (!val) return ''
            return (
              <Link className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`/proteins/${encodeURIComponent(String(val))}`}>
                {val}
              </Link>
            )
          },
          enableSorting: true,
        }
      }
      // Every accession reads the same way: the value links into MCRDB, and a
      // marker beside it opens NCBI. They each did something different before --
      // the protein accession went only to NCBI, the assembly only to us, and the
      // nucleotide accession was plain text.
      //
      // src_protein_accession is not unique: an IPG accession can stand for
      // thousands of records, so it opens the list of every record carrying that
      // protein (the table, searched for it) rather than an arbitrary one of them.
      // The record itself is one click away on its MCRDB id.
      if (k === 'src_protein_accession' || k === 'src_assembly_accession' || k === 'src_nucleotide_accession') {
        const internal = (val: string, row: any): string | null => {
          if (k === 'src_protein_accession') return `/table?accession=${encodeURIComponent(val)}`
          if (k === 'src_assembly_accession') return `/genomes/${encodeURIComponent(val)}`
          const asm = row?.src_assembly_accession
          if (asm) return `/genomes/${encodeURIComponent(String(asm))}?contig=${encodeURIComponent(val)}`
          // A contig without an assembly is drawn on the record's own page.
          return row?.mcrdb_id ? `/proteins/${encodeURIComponent(String(row.mcrdb_id))}#contig` : null
        }
        const ncbi = (val: string): string => {
          const path = k === 'src_protein_accession' ? 'protein'
            : k === 'src_assembly_accession' ? 'datasets/genome' : 'nuccore'
          return `https://www.ncbi.nlm.nih.gov/${path}/${encodeURIComponent(val)}`
        }
        return {
          accessorKey: k,
          header: k,
          cell: (info: any) => {
            const val = info.getValue() as string
            if (!val) return ''
            const href = internal(String(val), info.row.original)
            return (
              <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                {href?.startsWith('/table') ? (
                  // A full load: the table reads its URL only when it mounts.
                  <a className="font-mono text-xs text-primary underline-offset-4 hover:underline" href={href} title="All records carrying this protein">{val}</a>
                ) : href ? (
                  <Link className="font-mono text-xs text-primary underline-offset-4 hover:underline" href={href}>{val}</Link>
                ) : (
                  <span className="font-mono text-xs">{val}</span>
                )}
                <ExternalLink href={ncbi(String(val))} title="Open at NCBI">
                  <span className="sr-only">Open {val} at NCBI</span>
                </ExternalLink>
              </span>
            )
          },
          enableSorting: true,
        }
      }
      return { accessorKey: k, header: k, enableSorting: true }
    })

    // prepend selection column. Use react-table's own helpers so the header
    // reflects only the rows on the current page (the table is paginated
    // server-side) while selections made on other pages stay intact.
    const selectionCol: ColumnDef<any> = {
      id: 'select',
      header: ({ table }) => (
        <input
          type="checkbox"
          className="accent-primary size-4"
          aria-label="Select all rows on this page"
          checked={table.getIsAllRowsSelected()}
          ref={(el) => { if (el) el.indeterminate = table.getIsSomeRowsSelected() }}
          onChange={table.getToggleAllRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          className="accent-primary size-4"
          aria-label="Select row"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
        />
      ),
      size: 12,
    }

    return [selectionCol, ...cols]
  }, [data, visibleColumns])

  const table = useReactTable({
    data,
    // Stable primary key = mcrdb_id, fall back to source accession then index
    getRowId: (row: any, index) => String(row.mcrdb_id ?? row.src_protein_accession ?? index),
    columns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    // When sorting is lifted to the parent it is applied server-side over ALL
    // filtered rows (then paginated); tell react-table not to re-sort the page.
    manualSorting: typeof onSortingChange === 'function',
    getSortedRowModel: getSortedRowModel(),
    getCoreRowModel: getCoreRowModel(),
  })

  React.useEffect(() => {
    if (typeof onSelectionChange !== 'function') return
    // Report every selected id, not just the ones visible on the current page.
    // getRowId() is the row's protein_id (falling back to accession/index), so
    // the keys of rowSelection are exactly the target ids to report - this keeps
    // cross-page selections from being silently dropped on pagination.
    const selectedTargets = Object.keys(rowSelection).filter((k) => rowSelection[k])
    onSelectionChange(selectedTargets)
  }, [rowSelection, onSelectionChange])

  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="w-full bg-card rounded border border-primary/20 p-3">
      <PaginationBar pageIndex={pageIndex} pageSize={pageSize} pageCount={pageCount} total={total} onChange={onPaginationChangeAction} />
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort()
                  const sortState = header.column.getIsSorted()
                  return (
                    <TableHead key={header.id}>
                      {header.isPlaceholder ? null : (
                        canSort ? (
                          <button
                            className="flex items-center gap-1.5 hover:text-foreground"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <SortIcon state={sortState} />
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <PaginationBar pageIndex={pageIndex} pageSize={pageSize} pageCount={pageCount} total={total} onChange={onPaginationChangeAction} />
    </div>
  )
}
