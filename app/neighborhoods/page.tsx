'use client'

import * as React from 'react'
import Link from 'next/link'

type Item = { type_id: number; size: number; families: Record<string, number>; top_products: string | null; rep_assembly: string | null }

export default function NeighborhoodsIndex() {
  const [data, setData] = React.useState<{ items: Item[]; totalTypes: number; totalLoci: number } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let alive = true
    fetch('/api/neighborhoods', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [])

  return (
    <main className="w-full mx-auto max-w-5xl px-4 py-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Gene neighbourhood types</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recurring genetic contexts around mcr. Each mcr locus was reduced to the set of protein families flanking it
          within 5 kb (from an all-vs-all MMseqs2 clustering); contigs sharing that set form a type. The most common
          types are listed below; open a type to see its representative arrangement and every contig carrying it.
        </p>
        {data && (
          <p className="mt-1 text-xs text-muted-foreground">
            {data.totalTypes.toLocaleString()} types over {data.totalLoci.toLocaleString()} classified loci.
          </p>
        )}
      </div>

      {error && <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}

      {data && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium text-right">Contigs</th>
                <th className="px-3 py-2 font-medium">Families</th>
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
                    <span className="text-xs text-muted-foreground">{Object.keys(t.families).sort().join(', ')}</span>
                  </td>
                  <td className="px-3 py-1.5 text-xs text-muted-foreground">{t.top_products || <span className="italic">no annotated flanks</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
