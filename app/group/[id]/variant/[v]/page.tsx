'use client'

import * as React from 'react'
import { LoadingNote } from '@/components/ui/loading-note'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import BackLink from '@/app/components/BackLink'

type Item = {
  contig: string; assembly: string; protein_key: string | null
  mcr_family: string | null; mcr_subfamily: string | null; closest_subfamily: string | null
  length: number | null; genomad_classification: string | null
  mob_rep_type: string | null; mcr_genes_count: number | null
}

const fmtBp = (n: number | null) =>
  n == null ? '-' : n >= 1e6 ? `${(n / 1e6).toFixed(2)} Mb` : n >= 1e3 ? `${Math.round(n / 1e3)} kb` : `${n} bp`

export default function VariantContigsPage() {
  const params = useParams()
  const id = String(params?.id ?? '')
  const v = String(params?.v ?? '')
  const [data, setData] = React.useState<{ total: number; count: number; items: Item[] } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let alive = true
    fetch(`/api/group/${encodeURIComponent(id)}/variant/${encodeURIComponent(v)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [id, v])

  return (
    <main className="w-full mx-auto max-w-4xl px-4 py-6 space-y-4">
    {!data && !error && <div className="mb-3"><LoadingNote>Loading the contigs carrying this variant</LoadingNote></div>}
      <div>
        <h1 className="text-2xl font-bold">Contigs with this arrangement</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every mcr contig carrying variant {Number(v) + 1} of neighbourhood group #{id}: they share the same set of
          flanking gene families, so the arrangement drawn for this variant applies to all of them.
        </p>
        <BackLink
          fallbackHref={`/group/${encodeURIComponent(id)}`}
          fallbackLabel="Back to the arrangement"
          className="text-sm text-primary underline-offset-4 hover:underline"
        />
      </div>

      {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</div>}

      {data && (
        <>
          <p className="text-sm text-muted-foreground">
            {data.total.toLocaleString()} contig{data.total === 1 ? '' : 's'}
            {data.count < data.total && <> (showing the first {data.count.toLocaleString()})</>}
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Assembly</th>
                  <th className="px-3 py-2 font-medium">Contig</th>
                  <th className="px-3 py-2 font-medium">mcr</th>
                  <th className="px-3 py-2 font-medium">Length</th>
                  <th className="px-3 py-2 font-medium">Location</th>
                  <th className="px-3 py-2 font-medium">Replicon</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.contig} className="border-t">
                    <td className="px-3 py-1.5">
                      {m.assembly ? (
                        <Link className="font-mono text-xs text-primary underline-offset-4 hover:underline" href={`/genomes/${encodeURIComponent(m.assembly)}`}>
                          {m.assembly}
                        </Link>
                      ) : '-'}
                    </td>
                    {/* The contig opens its assembly on that contig, the same route a
                        protein record uses, instead of leaving the reader to find it. */}
                    <td className="px-3 py-1.5">
                      <Link
                        className="font-mono text-xs text-primary underline-offset-4 hover:underline"
                        // A contig deposited without an assembly (a plasmid, mostly) is
                        // shown on its mcr record instead.
                        href={m.assembly || !m.protein_key
                          ? `/genomes/${encodeURIComponent(m.assembly)}?contig=${encodeURIComponent(m.contig)}`
                          : `/proteins/${encodeURIComponent(m.protein_key)}#contig`}
                      >
                        {m.contig}
                      </Link>
                    </td>
                    <td className="px-3 py-1.5">
                      {m.mcr_subfamily || m.mcr_family || m.closest_subfamily || '-'}
                      {(m.mcr_genes_count ?? 0) > 1 && (
                        <span className="ml-1 text-xs text-muted-foreground">×{m.mcr_genes_count}</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 tabular-nums">{fmtBp(m.length)}</td>
                    <td className="px-3 py-1.5">{m.genomad_classification || '-'}</td>
                    <td className="px-3 py-1.5 font-mono text-xs">{m.mob_rep_type || '-'}</td>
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
