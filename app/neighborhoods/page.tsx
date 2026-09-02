'use client'

import * as React from 'react'
import Link from 'next/link'
import { Hint } from '@/components/ui/hint'
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu'

type Item = {
  group_id: number
  n_contigs: number
  n_variants: number
  families: Record<string, number>
  n_families: number
  top_products: string | null
}
type Payload = {
  items: Item[]
  total: number
  familyFacet: Array<{ family: string; types: number }>
  totalGroups: number
  totalVariants: number
  totalContigs: number
}

// Keys the API accepts for ?sortBy=. Must match SORT_SQL in the route.
type SortKey = 'group_id' | 'contigs' | 'variants'
type SortDir = 'asc' | 'desc'

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100]

function SortableHead({
  label,
  sortKey,
  sortBy,
  sortDir,
  onSort,
  className,
}: {
  label: string
  sortKey: SortKey
  sortBy: SortKey
  sortDir: SortDir
  onSort: (key: SortKey) => void
  className?: string
}) {
  const active = sortBy === sortKey
  return (
    <TableHead className={className}>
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

export default function NeighborhoodsIndex() {
  const [data, setData] = React.useState<Payload | null>(null)
  const [items, setItems] = React.useState<Item[]>([])
  const [total, setTotal] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [query, setQuery] = React.useState('')
  const [debouncedQuery, setDebouncedQuery] = React.useState('')
  const [families, setFamilies] = React.useState<string[]>([])
  const [crossFamily, setCrossFamily] = React.useState(false)
  const [multiVariantOnly, setMultiVariantOnly] = React.useState(false)
  const [pageIndex, setPageIndex] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [sortBy, setSortBy] = React.useState<SortKey>('contigs')
  const [sortDir, setSortDir] = React.useState<SortDir>('desc')

  // Debounce the flanking-gene search so we don't refetch on every keystroke.
  React.useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery((prev) => {
        if (prev !== query) setPageIndex(0)
        return query
      })
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  // Click a header: same column toggles asc/desc, a new column starts ascending.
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
        if (families.length) params.set('family', families.join(','))
        if (crossFamily) params.set('crossFamily', '1')
        if (multiVariantOnly) params.set('minVariants', '2')

        const response = await fetch(`/api/neighborhoods?${params.toString()}`, { signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return

        setData(payload)
        setItems(Array.isArray(payload.items) ? payload.items : [])
        setTotal(Number(payload.total ?? 0))
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setError('Unable to load neighbourhood groups.')
        setItems([])
        setTotal(0)
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    })()

    return () => controller.abort()
  }, [pageIndex, pageSize, sortBy, sortDir, debouncedQuery, families, crossFamily, multiVariantOnly])

  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const canPrevious = pageIndex > 0
  const canNext = pageIndex < pageCount - 1
  const facet = data?.familyFacet ?? []
  const anyFilter = query || families.length > 0 || crossFamily || multiVariantOnly

  return (
    <main className="w-full mx-auto max-w-6xl px-4 py-4 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Gene neighbourhood groups</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recurring genetic contexts around mcr, built from the genes within 10 kb either side of the gene.
          Open a group to compare its arrangement variants side by side. How the grouping is done is described
          in the documentation.
        </p>
        {data && (
          <p className="mt-1 text-xs text-muted-foreground">
            {data.totalGroups.toLocaleString()} similarity groups holding {data.totalVariants.toLocaleString()} distinct
            arrangements over {data.totalContigs.toLocaleString()} mcr contigs.
          </p>
        )}
      </div>

      {error && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded border bg-card p-2 text-sm">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search flanking genes (e.g. IS6, wbuC)…"
          className="h-8 min-w-[220px] rounded border bg-background px-2 text-sm"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="h-8 rounded border bg-background px-2 text-sm hover:bg-muted max-w-[260px] truncate">
              {families.length ? `Families: ${families.join(', ')}` : 'Families: all'}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
            {[...facet].sort((a, b) => a.family.localeCompare(b.family, 'en', { numeric: true })).map((f) => (
              <DropdownMenuCheckboxItem
                key={f.family}
                checked={families.includes(f.family)}
                onCheckedChange={(on) => {
                  setFamilies((prev) => (on ? [...prev, f.family] : prev.filter((x) => x !== f.family)))
                  setPageIndex(0)
                }}
              >
                {f.family === 'missing' ? 'mcr-?' : f.family}{' '}
                <span className="ml-1 text-muted-foreground">({f.types.toLocaleString()})</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded border bg-background px-2 text-sm">
          <input type="checkbox" className="accent-primary size-3.5" checked={crossFamily} onChange={(e) => { setCrossFamily(e.target.checked); setPageIndex(0) }} />
          cross-family only
        </label>
        <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded border bg-background px-2 text-sm">
          <input type="checkbox" className="accent-primary size-3.5" checked={multiVariantOnly} onChange={(e) => { setMultiVariantOnly(e.target.checked); setPageIndex(0) }} />
          multi-variant groups only
        </label>
        <Hint>
          A group holds contigs whose gene neighbourhoods are similar enough to be the same context, not identical.
          Within it, each distinct set of surrounding genes is one arrangement, so a multi-variant group is one where
          the context recurs but its details differ: usually a conserved core with a different insertion sequence
          beside it. Those are the informative ones, and the only ones worth a comparison drawing.
        </Hint>
        {anyFilter && (
          <button
            type="button"
            onClick={() => { setQuery(''); setFamilies([]); setCrossFamily(false); setMultiVariantOnly(false); setPageIndex(0) }}
            className="h-8 rounded border bg-background px-3 text-sm hover:bg-muted"
          >
            Clear
          </button>
        )}
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">{total.toLocaleString()} types</span>
      </div>

      <div className="bg-card rounded border border-primary/20 p-3 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead label="group" sortKey="group_id" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableHead label="contigs" sortKey="contigs" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableHead label="arrangements" sortKey="variants" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <TableHead>
                <span className="flex items-center gap-1.5">
                  mcr families
                  <Hint>
                    Which mcr families the contigs in this group carry, and how many contigs carry each.
                    &ldquo;cross-family&rdquo; marks a group that spans more than one named family, meaning the same
                    gene neighbourhood was found around different mcr genes.
                  </Hint>
                </span>
              </TableHead>
              <TableHead>
                <span className="flex items-center gap-1.5">
                  flanking genes
                  <Hint>The genes seen most often around the mcr gene in this group, commonest first.</Hint>
                </span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  Loading neighbourhood groups…
                </TableCell>
              </TableRow>
            ) : items.length > 0 ? (
              items.map((t) => (
                <TableRow key={t.group_id} className="align-top">
                  <TableCell>
                    <Link className="text-primary underline-offset-4 hover:underline" href={`/group/${t.group_id}`}>#{t.group_id}</Link>
                  </TableCell>
                  <TableCell className="tabular-nums">{t.n_contigs.toLocaleString()}</TableCell>
                  <TableCell className="tabular-nums">{t.n_variants.toLocaleString()}</TableCell>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-1">
                      {Object.entries(t.families).sort((a, b) => b[1] - a[1]).map(([f, n]) => (
                        <span
                          key={f}
                          className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground"
                          title={f === 'missing' ? 'The source gave no mcr family for these genes' : undefined}
                        >
                          {f === 'missing' ? 'mcr-?' : f}{n > 1 ? ` ×${n}` : ''}
                        </span>
                      ))}
                      {/* Spanning several families is a fact about the group, not about any
                          one family in it, so it is its own mark rather than a colour on
                          the chips: colouring mcr-1 amber reads as saying something about
                          mcr-1. */}
                      {t.n_families > 1 && (
                        <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                          cross-family
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    {t.top_products ? (
                      <span className="flex flex-wrap gap-1">
                        {t.top_products.split('|').map((product) => product.trim()).filter(Boolean).map((product, i) => (
                          <span
                            key={`${product}-${i}`}
                            className="rounded border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                          >
                            {product}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground italic">no annotated flanks</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  No groups match the current filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-end space-x-3 py-2">
        <div className="text-muted-foreground flex-1 text-sm">
          Page {pageIndex + 1} of {pageCount} ({total.toLocaleString()} rows total)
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
