"use client"

import * as React from "react"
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

import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const PAGE_SIZE_OPTIONS = [10, 20, 30, 50, 100]

export default function DataTable({ data, visibleColumns, total, pageIndex, pageSize, onPaginationChangeAction, sorting: sortingProp, onSortingChange, onSelectionChange }: { data: any[]; visibleColumns?: string[]; total: number; pageIndex: number; pageSize: number; onPaginationChangeAction: (updater: Updater<{ pageIndex: number; pageSize: number }>) => void; sorting?: SortingState; onSortingChange?: (s: SortingState) => void; onSelectionChange?: (selectedTargets: string[]) => void }) {
  const [internalSorting, setInternalSorting] = React.useState<SortingState>([])
  const [rowSelection, setRowSelection] = React.useState<Record<string, boolean>>({})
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
      // src_protein_accession is NOT unique (IPG groups collapse many records to
      // one accession), so it must NOT link to an internal record. Link out to its
      // NCBI protein page instead, where the meaning of the accession is clear.
      if (k === 'src_protein_accession') {
        return {
          accessorKey: k,
          header: k,
          cell: (info: any) => {
            const val = info.getValue() as string
            if (!val) return ''
            return (
              <a className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`https://www.ncbi.nlm.nih.gov/protein/${encodeURIComponent(String(val))}`} target="_blank" rel="noreferrer">
                {val}
              </a>
            )
          },
          enableSorting: true,
        }
      }
      if (k === 'src_assembly_accession') {
        return {
          accessorKey: k,
          header: k,
          cell: (info: any) => {
            const val = info.getValue() as string
            if (!val) return ''
            return (
              <Link className="text-primary underline-offset-4 hover:underline" href={`/genomes/${encodeURIComponent(String(val))}`}>
                {val}
              </Link>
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
          aria-label="Select all rows on this page"
          checked={table.getIsAllRowsSelected()}
          ref={(el) => { if (el) el.indeterminate = table.getIsSomeRowsSelected() }}
          onChange={table.getToggleAllRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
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
  const canPrevious = pageIndex > 0
  const canNext = pageIndex < pageCount - 1

  return (
    <div className="w-full bg-card rounded border border-primary/20 p-3">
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
                            className="flex items-center gap-2"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <span className="text-xs">{sortState === 'asc' ? '▲' : sortState === 'desc' ? '▼' : ''}</span>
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
      <div className="flex items-center justify-end space-x-3 py-4">
        <div className="text-muted-foreground flex-1 text-sm">
          Page {pageIndex + 1} of {pageCount} ({total} rows total)
        </div>

        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Rows per page</span>
          <select
            className="h-8 rounded border bg-background px-2 text-sm"
            value={pageSize}
            onChange={(e) => {
              const newSize = Number(e.target.value)
              onPaginationChangeAction({ pageIndex: 0, pageSize: newSize })
            }}
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div className="space-x-2">
          <Button variant="outline" size="sm" className="dark:bg-slate-700 dark:text-slate-200" onClick={() => onPaginationChangeAction({ pageIndex: Math.max(0, pageIndex - 1), pageSize })} disabled={!canPrevious}>
            Previous
          </Button>
          <Button variant="outline" size="sm" className="dark:bg-slate-700 dark:text-slate-200" onClick={() => onPaginationChangeAction({ pageIndex: Math.min(pageCount - 1, pageIndex + 1), pageSize })} disabled={!canNext}>
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
