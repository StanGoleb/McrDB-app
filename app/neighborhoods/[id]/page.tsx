'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'
import BackLink from '@/app/components/BackLink'
import NeighborhoodSynteny from './NeighborhoodSynteny'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu'

type Member = { assembly_id: string; contig_id: string; mcr_family: string | null; mcr_subfamily: string | null; closest_subfamily: string | null }
type TypeInfo = { type_id: number; size: number; families: Record<string, number>; top_products: string | null; rep_assembly: string | null; rep_contig: string | null }
type Gene = { start: number; end: number; strand: number; cluster: string; product: string; is_mcr: number }
type Synteny = { tracks: Array<{ contig: string; assembly: string; genes: Gene[] }>; clusterIndex: Record<string, number> }

type SortKey = 'assembly' | 'contig' | 'mcr'
type SortDir = 'asc' | 'desc'

function mcrLabel(m: Member): string {
  return m.mcr_subfamily || m.mcr_family || m.closest_subfamily || '-'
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

export default function NeighborhoodPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const [data, setData] = React.useState<{ type: TypeInfo; count: number; members: Member[]; synteny?: Synteny } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  // member-table controls
  const [filter, setFilter] = React.useState('')
  const [famSel, setFamSel] = React.useState<string[]>([])
  const [sortBy, setSortBy] = React.useState<SortKey>('assembly')
  const [sortDir, setSortDir] = React.useState<SortDir>('asc')

  React.useEffect(() => {
    let alive = true
    fetch(`/api/neighborhoods/${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(`request failed (${r.status})`); return r.json() })
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch((e) => { if (alive) setError(String(e?.message || e)) })
    return () => { alive = false }
  }, [id])

  const memberFamilies = React.useMemo(() => {
    const s = new Set<string>()
    for (const m of data?.members ?? []) s.add(mcrLabel(m))
    return Array.from(s).sort()
  }, [data])

  const visible = React.useMemo(() => {
    let rows = data?.members ?? []
    const f = filter.trim().toLowerCase()
    if (f) rows = rows.filter((m) => m.assembly_id.toLowerCase().includes(f) || m.contig_id.toLowerCase().includes(f))
    if (famSel.length) rows = rows.filter((m) => famSel.includes(mcrLabel(m)))
    const dir = sortDir === 'asc' ? 1 : -1
    const key = (m: Member) => (sortBy === 'assembly' ? m.assembly_id : sortBy === 'contig' ? m.contig_id : mcrLabel(m))
    return [...rows].sort((a, b) => dir * key(a).localeCompare(key(b)))
  }, [data, filter, famSel, sortBy, sortDir])

  // Click a header: same column toggles asc/desc, a new column starts ascending.
  function toggleSort(key: SortKey) {
    if (key === sortBy) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir('asc')
    }
  }

  const anyFilter = filter || famSel.length > 0

  return (
    <main className="w-full mx-auto max-w-4xl px-4 py-6 space-y-4">
      <div>
        <div className="mb-1"><BackLink fallbackHref="/neighborhoods" fallbackLabel="← back to all types" className="text-sm text-primary underline-offset-4 hover:underline" /></div>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">Gene neighbourhood type #{id}</h1>
          <Link href="/neighborhoods" className="text-sm text-primary underline-offset-4 hover:underline">All types</Link>
        </div>
      </div>

      {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}

      {data && (
        <>
          {/* headline: compact one-liner */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-medium">{data.type.size.toLocaleString()} mcr contigs</span>
            <span className="text-muted-foreground">·</span>
            {Object.entries(data.type.families).sort((a, b) => b[1] - a[1]).map(([f, n]) => (
              <span key={f} className="text-xs text-muted-foreground">{f} ({n})</span>
            ))}
          </div>

          {/* the figure: to-scale gene arrows, mcr-aligned, coloured by orthologue cluster */}
          {data.synteny && data.synteny.tracks.length > 0 && (
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold">Neighbourhood arrangement</h2>
              <NeighborhoodSynteny tracks={data.synteny.tracks} clusterIndex={data.synteny.clusterIndex} />
              <p className="text-xs text-muted-foreground">
                Representative arrangement of this neighbourhood, to scale. Arrow direction is the gene strand; the mcr gene
                is red. All {data.type.size.toLocaleString()} contigs in this group share this flank content.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="text-sm font-semibold">All occurrences ({data.type.size.toLocaleString()} contigs)</h2>

            <div className="flex flex-wrap items-center gap-2 rounded border bg-card p-2 text-sm">
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search assembly / contig…"
                className="h-8 min-w-[220px] rounded border bg-background px-2 text-sm"
              />
              {memberFamilies.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className="h-8 rounded border bg-background px-2 text-sm hover:bg-muted max-w-[260px] truncate">
                      {famSel.length ? `mcr: ${famSel.join(', ')}` : 'mcr: all'}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                    {memberFamilies.map((f) => (
                      <DropdownMenuCheckboxItem
                        key={f}
                        checked={famSel.includes(f)}
                        onCheckedChange={(on) => setFamSel((prev) => (on ? [...prev, f] : prev.filter((x) => x !== f)))}
                      >
                        {f}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {anyFilter && (
                <button
                  type="button"
                  onClick={() => { setFilter(''); setFamSel([]) }}
                  className="h-8 rounded border bg-background px-3 text-sm hover:bg-muted"
                >
                  Clear
                </button>
              )}
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {visible.length.toLocaleString()} of {data.members.length.toLocaleString()} contigs
              </span>
            </div>

            {data.members.length < data.type.size && (
              <p className="text-xs text-muted-foreground">Listing the first {data.members.length.toLocaleString()} contigs of {data.type.size.toLocaleString()}.</p>
            )}

            <div className="bg-card rounded border border-primary/20 p-3 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableHead label="assembly" sortKey="assembly" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                    <SortableHead label="contig" sortKey="contig" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                    <SortableHead label="mcr" sortKey="mcr" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.length > 0 ? (
                    visible.map((m) => (
                      <TableRow key={`${m.assembly_id}/${m.contig_id}`}>
                        <TableCell>
                          <Link className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`/genomes/${encodeURIComponent(m.assembly_id)}`}>
                            {m.assembly_id}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{m.contig_id}</TableCell>
                        <TableCell>{mcrLabel(m)}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                        No contigs match the filter.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
