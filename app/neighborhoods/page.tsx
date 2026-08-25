'use client'

import * as React from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu'

type Item = {
  type_id: number
  size: number
  families: Record<string, number>
  n_families: number
  top_products: string | null
  rep_assembly: string | null
}
type Payload = {
  items: Item[]
  total: number
  page: number
  pageSize: number
  familyFacet: Array<{ family: string; types: number }>
  totalTypes: number
  totalLoci: number
}

type SortBy = 'size' | 'type_id' | 'families'

export default function NeighborhoodsIndex() {
  const [data, setData] = React.useState<Payload | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)

  // filters
  const [qInput, setQInput] = React.useState('')
  const [q, setQ] = React.useState('') // debounced
  const [families, setFamilies] = React.useState<string[]>([])
  const [crossFamily, setCrossFamily] = React.useState(false)
  const [includeSingletons, setIncludeSingletons] = React.useState(false)
  const [sortBy, setSortBy] = React.useState<SortBy>('size')
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('desc')
  const [page, setPage] = React.useState(1)

  // debounce the free-text search
  React.useEffect(() => {
    const t = setTimeout(() => { setQ(qInput.trim()); setPage(1) }, 300)
    return () => clearTimeout(t)
  }, [qInput])

  React.useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (families.length) p.set('family', families.join(','))
    if (crossFamily) p.set('crossFamily', '1')
    if (includeSingletons) p.set('minSize', '1')
    p.set('sortBy', sortBy)
    p.set('sortDir', sortDir)
    p.set('page', String(page))
    fetch(`/api/neighborhoods?${p.toString()}`, { cache: 'no-store', signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(`request failed (${r.status})`); return r.json() })
      .then((d) => { if (!controller.signal.aborted) { if (d?.error) setError(String(d.error)); else { setError(null); setData(d) } } })
      .catch((e) => { if (!controller.signal.aborted) setError(String(e?.message || e)) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [q, families, crossFamily, includeSingletons, sortBy, sortDir, page])

  const toggleSort = (col: SortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    else { setSortBy(col); setSortDir('desc') }
    setPage(1)
  }
  const arrow = (col: SortBy) => (sortBy === col ? (sortDir === 'desc' ? ' ▼' : ' ▲') : '')

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const facet = data?.familyFacet ?? []

  return (
    <main className="w-full mx-auto max-w-6xl px-4 py-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Gene neighbourhood types</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recurring genetic contexts around mcr. Each mcr locus was reduced to the set of protein families flanking it
          within 5 kb (from an all-vs-all MMseqs2 clustering); contigs sharing that set form a type. Open a type to see
          its representative arrangement and every contig carrying it.
        </p>
        {data && (
          <p className="mt-1 text-xs text-muted-foreground">
            {data.totalTypes.toLocaleString()} types over {data.totalLoci.toLocaleString()} classified loci.
          </p>
        )}
      </div>

      {/* controls */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          placeholder="Search flanking genes (e.g. IS6, wbuC, phosphoethanolamine)…"
          className="h-8 w-80 max-w-full rounded border bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-ring"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="text-xs px-2 py-1">
              {families.length ? `Families: ${families.join(', ')}` : 'All families'}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
            {facet.map((f) => (
              <DropdownMenuCheckboxItem
                key={f.family}
                checked={families.includes(f.family)}
                onCheckedChange={(on) => {
                  setFamilies((prev) => (on ? [...prev, f.family] : prev.filter((x) => x !== f.family)))
                  setPage(1)
                }}
              >
                {f.family} <span className="ml-1 text-muted-foreground">({f.types.toLocaleString()})</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs">
          <input type="checkbox" className="accent-primary size-3.5" checked={crossFamily} onChange={(e) => { setCrossFamily(e.target.checked); setPage(1) }} />
          cross-family only
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs">
          <input type="checkbox" className="accent-primary size-3.5" checked={includeSingletons} onChange={(e) => { setIncludeSingletons(e.target.checked); setPage(1) }} />
          include singletons
        </label>
        {data && (
          <span className="ml-auto text-xs text-muted-foreground">
            {data.total.toLocaleString()} matching type{data.total === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}

      {data && (
        <>
          <div className={`overflow-x-auto rounded-lg border ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">
                    <button className="hover:underline" onClick={() => toggleSort('type_id')}>Type{arrow('type_id')}</button>
                  </th>
                  <th className="px-3 py-2 font-medium text-right">
                    <button className="hover:underline" onClick={() => toggleSort('size')}>Contigs{arrow('size')}</button>
                  </th>
                  <th className="px-3 py-2 font-medium">
                    <button className="hover:underline" onClick={() => toggleSort('families')}>Families{arrow('families')}</button>
                  </th>
                  <th className="px-3 py-2 font-medium">Flanking genes</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.type_id} className="border-t align-top">
                    <td className="px-3 py-1.5">
                      <Link className="text-primary underline-offset-4 hover:underline font-medium" href={`/neighborhoods/${t.type_id}`}>#{t.type_id}</Link>
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{t.size.toLocaleString()}</td>
                    <td className="px-3 py-1.5">
                      <span className="flex flex-wrap gap-1">
                        {Object.entries(t.families).sort((a, b) => b[1] - a[1]).map(([f, n]) => (
                          <span
                            key={f}
                            className={`rounded border px-1.5 py-0.5 text-[11px] ${t.n_families > 1 ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}`}
                          >
                            {f}{n > 1 ? ` ×${n}` : ''}
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-xs text-muted-foreground">{t.top_products || <span className="italic">no annotated flanks</span>}</td>
                  </tr>
                ))}
                {data.items.length === 0 && (
                  <tr><td colSpan={4} className="px-3 py-6 text-center text-sm text-muted-foreground">No types match the current filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</Button>
            <span className="text-xs text-muted-foreground">page {page} of {totalPages.toLocaleString()}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next →</Button>
          </div>
        </>
      )}
    </main>
  )
}
