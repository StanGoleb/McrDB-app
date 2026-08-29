'use client'

import * as React from 'react'
import { LoadingNote } from '@/components/ui/loading-note'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import SimilaritySynteny from './SimilaritySynteny'
import BackLink from '@/app/components/BackLink'

type Gene = { start: number; end: number; strand: number; product: string; is_mcr: number }
type Track = { contig: string; assembly: string; shared: number; jaccard: number; isQuery: boolean; genes: Gene[] }

export default function SimilarPage() {
  const params = useParams()
  const contig = String(params?.contig ?? '')
  const [data, setData] = React.useState<{ tracks: Track[]; productIndex: Record<string, number>; count?: number; note?: string } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let alive = true
    fetch(`/api/similar/${encodeURIComponent(contig)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [contig])

  const qassembly = data?.tracks?.find((t) => t.isQuery)?.assembly

  return (
    <main className="w-full mx-auto max-w-5xl px-4 py-6 space-y-4">
    {!data && !error && <div className="mb-3"><LoadingNote>Looking for contigs with a similar context</LoadingNote></div>}
      <div>
        <h1 className="text-2xl font-bold">Similar gene neighbourhoods</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          mcr contigs whose flanking genes overlap those of <span className="font-mono text-foreground">{contig}</span>,
          ranked by shared genes. Unlike an exact-match group, these are related but not identical contexts, so the
          differences (gene gains, losses, rearrangements) are what to look at.
        </p>
        <BackLink
          fallbackHref={qassembly ? `/genomes/${encodeURIComponent(qassembly)}` : '/genomes'}
          fallbackLabel="Back to the genome"
          className="text-sm text-primary underline-offset-4 hover:underline"
        />
      </div>

      {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}

      {data && data.tracks.length <= 1 && (
        <p className="text-sm text-muted-foreground">
          {data.note ?? 'No other contig shares an annotated gene neighbourhood with this one.'}
        </p>
      )}

      {data && data.tracks.length > 1 && (
        <>
          <SimilaritySynteny tracks={data.tracks} productIndex={data.productIndex} />
          <p className="text-xs text-muted-foreground">
            Top row (shaded) is the query contig; each row below is a similar contig, to scale and aligned on the mcr gene
            (red). Genes with the same colour in the same column are the same product (shared context); grey genes are
            unannotated. Hover a gene for its product; a contig label links to its genome.
          </p>
        </>
      )}
    </main>
  )
}
