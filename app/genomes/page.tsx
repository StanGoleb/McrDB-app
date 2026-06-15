'use client'

import * as React from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type GenomeRow = {
  assembly_accession: string
  ncbi_url: string | null
  n_contigs_total: number | null
  n_contigs_mcr: number | null
  n_contigs_coex: number | null
  annotated_environment: string | null
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]

function formatNumber(value: number | null) {
  return value == null ? '—' : String(value)
}

export default function GenomesPage() {
  const [data, setData] = React.useState<GenomeRow[]>([])
  const [total, setTotal] = React.useState(0)
  const [pageIndex, setPageIndex] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    ;(async () => {
      try {
        setLoading(true)
        setError(null)

        const params = new URLSearchParams()
        params.set('page', String(pageIndex + 1))
        params.set('pageSize', String(pageSize))

        const response = await fetch(`/api/genomes?${params.toString()}`, { signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return

        setData(Array.isArray(payload.items) ? payload.items : [])
        setTotal(Number(payload.total ?? 0))
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setError('Unable to load genomes.')
        setData([])
        setTotal(0)
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    })()

    return () => controller.abort()
  }, [pageIndex, pageSize])

  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const canPrevious = pageIndex > 0
  const canNext = pageIndex < pageCount - 1

  return (
    <main className="w-full mx-auto px-4 py-4 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Genomes</h1>
          <p className="text-sm text-muted-foreground">Assembly records from <span className="font-mono">genomes.sqlite</span>.</p>
        </div>
        <Link href="/table" className="px-3 py-2 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-secondary/40 transition-colors text-sm">
          Back to proteins
        </Link>
      </div>

      {error && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="bg-card rounded border border-primary/20 p-3 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>assembly_accession</TableHead>
              <TableHead>ncbi_url</TableHead>
              <TableHead>n_contigs_total</TableHead>
              <TableHead>n_contigs_mcr</TableHead>
              <TableHead>n_contigs_coex</TableHead>
              <TableHead>environment</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Loading genomes…
                </TableCell>
              </TableRow>
            ) : data.length > 0 ? (
              data.map((row) => (
                <TableRow key={row.assembly_accession}>
                  <TableCell>
                    <Link className="text-primary underline-offset-4 hover:underline" href={`/genomes/${encodeURIComponent(row.assembly_accession)}`}>
                      {row.assembly_accession}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {row.ncbi_url ? (
                      <a className="text-primary underline-offset-4 hover:underline" href={row.ncbi_url} target="_blank" rel="noreferrer">
                        NCBI
                      </a>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>{formatNumber(row.n_contigs_total)}</TableCell>
                  <TableCell>{formatNumber(row.n_contigs_mcr)}</TableCell>
                  <TableCell>{formatNumber(row.n_contigs_coex)}</TableCell>
                  <TableCell>{row.annotated_environment || '—'}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No genomes found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-end space-x-3 py-2">
        <div className="text-muted-foreground flex-1 text-sm">
          Page {pageIndex + 1} of {pageCount} ({total} rows total)
        </div>

        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Rows per page</span>
          <select
            className="h-8 rounded border bg-background px-2 text-sm"
            value={pageSize}
            onChange={(e) => {
              setPageIndex(0)
              setPageSize(Number(e.target.value))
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
          <Button variant="outline" size="sm" className="dark:bg-slate-700 dark:text-slate-200" onClick={() => setPageIndex(Math.max(0, pageIndex - 1))} disabled={!canPrevious}>
            Previous
          </Button>
          <Button variant="outline" size="sm" className="dark:bg-slate-700 dark:text-slate-200" onClick={() => setPageIndex(Math.min(pageCount - 1, pageIndex + 1))} disabled={!canNext}>
            Next
          </Button>
        </div>
      </div>
    </main>
  )
}