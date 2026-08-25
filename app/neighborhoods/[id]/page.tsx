'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import NeighborhoodSynteny from './NeighborhoodSynteny'
import { Button } from '@/components/ui/button'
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

type SortCol = 'assembly' | 'contig' | 'mcr'

function mcrLabel(m: Member): string {
  return m.mcr_subfamily || m.mcr_family || m.closest_subfamily || '-'
}

export default function NeighborhoodPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const [data, setData] = React.useState<{ type: TypeInfo; count: number; members: Member[]; synteny?: Synteny } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  // member-table controls
  const [filter, setFilter] = React.useState('')
  const [famSel, setFamSel] = React.useState<string[]>([])
  const [sortCol, setSortCol] = React.useState<SortCol>('assembly')
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('asc')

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
    const key = (m: Member) => (sortCol === 'assembly' ? m.assembly_id : sortCol === 'contig' ? m.contig_id : mcrLabel(m))
    return [...rows].sort((a, b) => dir * key(a).localeCompare(key(b)))
  }, [data, filter, famSel, sortCol, sortDir])

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortCol(col); setSortDir('asc') }
  }
  const arrow = (col: SortCol) => (sortCol === col ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '')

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

          <div className="rounded-lg border">
            <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
              <h2 className="text-sm font-semibold">All occurrences ({data.type.size.toLocaleString()} contigs)</h2>
              <span className="ml-auto flex flex-wrap items-center gap-2">
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter assembly / contig…"
                  className="h-7 w-56 max-w-full rounded border bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-ring"
                />
                {memberFamilies.length > 1 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="h-7 text-xs px-2">
                        {famSel.length ? `mcr: ${famSel.join(', ')}` : 'All mcr'}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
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
              </span>
            </div>
            {(filter || famSel.length > 0) && (
              <p className="px-3 pt-1 text-xs text-muted-foreground">{visible.length.toLocaleString()} of {data.members.length.toLocaleString()} shown</p>
            )}
            {data.members.length < data.type.size && (
              <p className="px-3 pt-1 text-xs text-muted-foreground">Listing the first {data.members.length.toLocaleString()} contigs of {data.type.size.toLocaleString()}.</p>
            )}
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-2 font-medium"><button className="hover:underline" onClick={() => toggleSort('assembly')}>Assembly{arrow('assembly')}</button></th>
                    <th className="px-3 py-2 font-medium"><button className="hover:underline" onClick={() => toggleSort('contig')}>Contig{arrow('contig')}</button></th>
                    <th className="px-3 py-2 font-medium"><button className="hover:underline" onClick={() => toggleSort('mcr')}>mcr{arrow('mcr')}</button></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((m) => (
                    <tr key={`${m.assembly_id}/${m.contig_id}`} className="border-t">
                      <td className="px-3 py-1.5">
                        <Link className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`/genomes/${encodeURIComponent(m.assembly_id)}`}>
                          {m.assembly_id}
                        </Link>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-xs">{m.contig_id}</td>
                      <td className="px-3 py-1.5">{mcrLabel(m)}</td>
                    </tr>
                  ))}
                  {visible.length === 0 && (
                    <tr><td colSpan={3} className="px-3 py-6 text-center text-sm text-muted-foreground">No contigs match the filter.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
