'use client'

import * as React from 'react'
import { ExternalLink } from '@/components/ui/external-link'
import Link from 'next/link'
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import ContigHistogram from './ContigHistogram'

type GenomeRow = {
  assembly_accession: string
  ncbi_url: string | null
  n_contigs_total: number | null
  n_contigs_mcr: number | null
  n_contigs_coex: number | null
  annotated_environment: string | null
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]

// Keys the API accepts for ?sortBy=. Must match SORT_COLUMNS in the route.
type SortKey =
  | 'assembly_accession'
  | 'n_contigs_total'
  | 'n_contigs_mcr'
  | 'n_contigs_coex'
  | 'annotated_environment'
type SortDir = 'asc' | 'desc'

function formatNumber(value: number | null) {
  return value == null ? '-' : String(value)
}

function SortableHead({
  label,
  sortKey,
  sortBy,
  sortDir,
  onSort,
}: {
  label: string
  sortKey: SortKey
  sortBy: SortKey
  sortDir: SortDir
  onSort: (key: SortKey) => void
}) {
  const active = sortBy === sortKey
  return (
    <TableHead>
      <button
        type="button"
        className="flex items-center gap-2 hover:text-foreground"
        onClick={() => onSort(sortKey)}
        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        {label}
        {active ? (
          sortDir === 'asc' ? <ChevronUp className="size-3.5 shrink-0 text-foreground/70" /> : <ChevronDown className="size-3.5 shrink-0 text-foreground/70" />
        ) : (
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground/40" />
        )}
      </button>
    </TableHead>
  )
}

export default function GenomesPage() {
  const [data, setData] = React.useState<GenomeRow[]>([])
  const [total, setTotal] = React.useState(0)
  const [pageIndex, setPageIndex] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [sortBy, setSortBy] = React.useState<SortKey>('assembly_accession')
  const [sortDir, setSortDir] = React.useState<SortDir>('asc')
  const [query, setQuery] = React.useState('')
  const [debouncedQuery, setDebouncedQuery] = React.useState('')
  const [environment, setEnvironment] = React.useState('')
  const [environments, setEnvironments] = React.useState<string[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  // Restore the view from the URL once, so returning to this page (browser back,
  // a shared link) brings back the same filter, page and ordering.
  const restored = React.useRef(false)
  const prevQuery = React.useRef<string | null>(null)
  React.useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search)
      const q = sp.get('q'); if (q) { setQuery(q); setDebouncedQuery(q); prevQuery.current = q }
      const env = sp.get('environment'); if (env) setEnvironment(env)
      const p = Number(sp.get('page')); if (Number.isFinite(p) && p > 0) setPageIndex(p - 1)
      const ps = Number(sp.get('pageSize')); if (Number.isFinite(ps) && ps > 0) setPageSize(ps)
      const sb = sp.get('sortBy'); if (sb) setSortBy(sb as SortKey)
      const sd = sp.get('sortDir'); if (sd === 'desc' || sd === 'asc') setSortDir(sd as SortDir)
    } catch {}
    restored.current = true
  }, [])

  // Mirror the current view into the URL (replace, so we don't spam history).
  React.useEffect(() => {
    if (!restored.current) return
    const sp = new URLSearchParams()
    if (debouncedQuery) sp.set('q', debouncedQuery)
    if (environment) sp.set('environment', environment)
    if (pageIndex > 0) sp.set('page', String(pageIndex + 1))
    if (pageSize !== 20) sp.set('pageSize', String(pageSize))
    if (sortBy !== 'assembly_accession') sp.set('sortBy', sortBy)
    if (sortDir !== 'asc') sp.set('sortDir', sortDir)
    const qs = sp.toString()
    try { window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname) } catch {}
  }, [debouncedQuery, environment, pageIndex, pageSize, sortBy, sortDir])

  // Debounce the accession search so we don't refetch on every keystroke. Only a
  // real change to the typed query resets to page 1, so restoring a view from the
  // URL keeps its page.
  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query)
      if (prevQuery.current !== null && prevQuery.current !== query) setPageIndex(0)
      prevQuery.current = query
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  // Click a header: same column toggles asc/desc, a new column starts ascending.
  // Always jump back to the first page so the new order is visible.
  function toggleSort(key: SortKey) {
    if (key === sortBy) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir('asc')
    }
    setPageIndex(0)
  }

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
        params.set('sortBy', sortBy)
        params.set('sortDir', sortDir)
        if (debouncedQuery) params.set('q', debouncedQuery)
        if (environment) params.set('environment', environment)

        const response = await fetch(`/api/genomes?${params.toString()}`, { signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return

        setData(Array.isArray(payload.items) ? payload.items : [])
        setTotal(Number(payload.total ?? 0))
        if (Array.isArray(payload.environments) && payload.environments.length) {
          setEnvironments(payload.environments)
        }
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
  }, [pageIndex, pageSize, sortBy, sortDir, debouncedQuery, environment])

  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const canPrevious = pageIndex > 0
  const canNext = pageIndex < pageCount - 1

  return (
    <main className="w-full mx-auto px-4 py-4 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Genomes</h1>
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

      <details className="group rounded border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-medium">
          <span>Contig length distribution</span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t p-3">
          <p className="mb-3 text-xs text-muted-foreground">
            Length of the mcr-carrying contigs on a logarithmic scale, coloured by geNomad classification.
            Plasmid contigs cluster at the smaller sizes and chromosomal contigs at the larger, showing where the mcr
            genes reside. Classification is available for the mcr contigs only.
          </p>
          <ContigHistogram query={debouncedQuery} environment={environment} />
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2 rounded border bg-card p-2 text-sm">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search assembly accession…"
          className="h-8 min-w-[220px] rounded border bg-background px-2 text-sm"
        />
        <select
          value={environment}
          onChange={(e) => { setEnvironment(e.target.value); setPageIndex(0) }}
          className="h-8 rounded border bg-background px-2 text-sm max-w-[260px]"
        >
          <option value="">Environment: all</option>
          {environments.map((env) => (
            <option key={env} value={env}>{env}</option>
          ))}
        </select>
        {(query || environment) && (
          <button
            type="button"
            onClick={() => { setQuery(''); setEnvironment(''); setPageIndex(0) }}
            className="h-8 rounded border bg-background px-3 text-sm hover:bg-muted"
          >
            Clear
          </button>
        )}
        <span className="ml-auto text-xs text-muted-foreground tabular-nums" title="NCBI issues the same assembly a GenBank and a RefSeq accession; both copies are listed, and they share a numeric core.">
              {total.toLocaleString()} assembly records
            </span>
      </div>

      <div className="bg-card rounded border border-primary/20 p-3 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="assembly_accession" sortKey="assembly_accession" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <TableHead>ncbi_url</TableHead>
              <SortableHead label="n_contigs_total" sortKey="n_contigs_total" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableHead label="n_contigs_mcr" sortKey="n_contigs_mcr" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableHead label="n_contigs_coex" sortKey="n_contigs_coex" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableHead label="environment" sortKey="annotated_environment" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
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
                      <ExternalLink href={row.ncbi_url}>NCBI</ExternalLink>
                    ) : (
                      '-'
                    )}
                  </TableCell>
                  <TableCell>{formatNumber(row.n_contigs_total)}</TableCell>
                  <TableCell>{formatNumber(row.n_contigs_mcr)}</TableCell>
                  <TableCell>{formatNumber(row.n_contigs_coex)}</TableCell>
                  <TableCell>{row.annotated_environment || '-'}</TableCell>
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