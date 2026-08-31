'use client'

import * as React from 'react'
import { geneColor, MCR_FILL, NEUTRAL_FILL } from '@/lib/colors'
import { LoadingNote } from '@/components/ui/loading-note'
import { useParams } from 'next/navigation'
import GroupSynteny from './GroupSynteny'
import BackLink from '@/app/components/BackLink'
import { ClusterLevelPicker, DEFAULT_CLUSTER_LEVEL, type ClusterLevel } from '@/components/ui/cluster-level'

const BACK_CLS = 'text-sm text-primary underline-offset-4 hover:underline'

type Gene = { rel_start: number; rel_end: number; strand: number; cluster: string; product: string; is_mcr: number }
type Variant = { contig: string; assembly: string; size: number; variantIdx: number; genes: Gene[] }
type Column = { cluster: string; label: string; median: number; isMcr: boolean }


export default function GroupPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const [data, setData] = React.useState<{ variants: Variant[]; columns: Column[]; totalContigs: number; totalVariants: number; hasClinker?: boolean } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [level, setLevel] = React.useState<ClusterLevel>(DEFAULT_CLUSTER_LEVEL)

  React.useEffect(() => {
    let alive = true
    fetch(`/api/group/${encodeURIComponent(id)}?level=${level}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [id, level])

  // Colour per gene family, ordered by position relative to the mcr.
  const colorIdx = React.useMemo(() => {
    const m: Record<string, number> = {}
    data?.columns.filter((c) => !c.isMcr).forEach((c, i) => { m[c.cluster] = i })
    return m
  }, [data])
  const colorOf = React.useCallback((g: Gene) => {
    if (g.is_mcr) return MCR_FILL
    const i = colorIdx[g.cluster]
    return geneColor(i)
  }, [colorIdx])

  return (
    <main className="w-full mx-auto max-w-[1600px] px-4 py-6 space-y-4">
    {!data && !error && <div className="mb-3"><LoadingNote>Loading the group</LoadingNote></div>}
      <div>
        <div className="mb-1"><BackLink fallbackHref="/genomes" fallbackLabel="Back to genomes" className={BACK_CLS} /></div>
        <h1 className="text-2xl font-bold">Gene neighbourhood group #{id}</h1>
        {data && (
          <p className="mt-1 text-sm text-muted-foreground">
            {data.totalVariants.toLocaleString()} distinct arrangement{data.totalVariants === 1 ? '' : 's'} across{' '}
            {data.totalContigs.toLocaleString()} mcr contigs
            {data.totalVariants > data.variants.length
              ? `, of which the ${data.variants.length} most common are drawn below`
              : ''}
            . All variants share most of their flanking genes (grouped by gene families clustered by sequence, not
            annotation text); the differences between rows are the point.
            {data.hasClinker && (
              <>
                {' '}
                <a
                  href={`/api/clinker/${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  Open the interactive clinker alignment
                </a>{' '}
                for the sequence-level comparison of this group&apos;s representative loci.
              </>
            )}
          </p>
        )}
      </div>

      {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</div>}

      {data && (
        <section className="space-y-2">
          <ClusterLevelPicker value={level} onChange={setLevel} />
          <GroupSynteny variants={data.variants} colorOf={colorOf} groupId={id} />
          <p className="text-xs text-muted-foreground">
            Each row is one arrangement variant, drawn to scale and aligned on the mcr (red). Arrow direction is the gene
            strand and genes are labelled where they fit; hover a gene for its full product and distance from the mcr.
            The contig count links to every contig carrying that arrangement, so a row is not a hand-picked example: the
            named contig is only the locus the row was drawn from.
          </p>
        </section>
      )}
    </main>
  )
}
