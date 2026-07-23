'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import NeighborhoodSynteny from './NeighborhoodSynteny'

type Member = { assembly_id: string; contig_id: string; mcr_family: string | null; mcr_subfamily: string | null; closest_subfamily: string | null }
type TypeInfo = { type_id: number; size: number; families: Record<string, number>; top_products: string | null; rep_assembly: string | null; rep_contig: string | null }
type Gene = { start: number; end: number; strand: number; cluster: string; product: string; is_mcr: number }
type Synteny = { tracks: Array<{ contig: string; assembly: string; genes: Gene[] }>; clusterIndex: Record<string, number> }

export default function NeighborhoodPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const [data, setData] = React.useState<{ type: TypeInfo; count: number; members: Member[]; synteny?: Synteny } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let alive = true
    fetch(`/api/neighborhoods/${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [id])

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

          <div className="overflow-x-auto rounded-lg border">
            <h2 className="px-3 pt-3 text-sm font-semibold">All occurrences ({data.type.size.toLocaleString()} contigs)</h2>
            <table className="mt-2 w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Assembly</th>
                  <th className="px-3 py-2 font-medium">Contig</th>
                  <th className="px-3 py-2 font-medium">mcr</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={`${m.assembly_id}/${m.contig_id}`} className="border-t">
                    <td className="px-3 py-1.5">
                      <Link className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`/genomes/${encodeURIComponent(m.assembly_id)}`}>
                        {m.assembly_id}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5 font-mono text-xs">{m.contig_id}</td>
                    <td className="px-3 py-1.5">{m.mcr_subfamily || m.mcr_family || m.closest_subfamily || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  )
}
