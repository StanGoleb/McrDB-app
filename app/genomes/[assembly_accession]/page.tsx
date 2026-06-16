'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import ContigList, { type ContigWithHits } from './ContigList'

type GenomeRow = {
  assembly_accession: string
  ncbi_url: string | null
  n_contigs_total: number | null
  n_contigs_mcr: number | null
  n_contigs_coex: number | null
  annotated_environment: string | null
}

function readParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value
  return raw ? decodeURIComponent(raw) : ''
}

function formatNumber(value: number | null) {
  return value == null ? '-' : String(value)
}

export default function GenomeDetailsPage() {
  const params = useParams<{ assembly_accession?: string | string[] }>()
  const assemblyAcc = readParam(params?.assembly_accession)

  const [genome, setGenome] = React.useState<GenomeRow | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [contigs, setContigs] = React.useState<ContigWithHits[] | null>(null)
  const [contigsLoading, setContigsLoading] = React.useState(false)
  const [contigsError, setContigsError] = React.useState<string | null>(null)
  const [includeEmpty, setIncludeEmpty] = React.useState(false)
  const [totalContigs, setTotalContigs] = React.useState<number | null>(null)

  React.useEffect(() => {
    if (!assemblyAcc) {
      setGenome(null)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    ;(async () => {
      try {
        setLoading(true)
        setError(null)

        const response = await fetch(`/api/genomes/${encodeURIComponent(assemblyAcc)}`, { signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return
        setGenome(payload)
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setError('Unable to load genome details.')
        setGenome(null)
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    })()

    return () => controller.abort()
  }, [assemblyAcc])

  React.useEffect(() => {
    if (!assemblyAcc) {
      setContigs(null)
      setContigsLoading(false)
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    ;(async () => {
      try {
        setContigsLoading(true)
        setContigsError(null)

        const url = `/api/genomes/${encodeURIComponent(assemblyAcc)}/contigs${includeEmpty ? '?include_empty=true' : ''}`
        const response = await fetch(url, { signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return
        setContigs(Array.isArray(payload?.contigs) ? payload.contigs : [])
        setTotalContigs(typeof payload?.n_contigs_total === 'number' ? payload.n_contigs_total : null)
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setContigsError('Unable to load contigs.')
        setContigs(null)
      } finally {
        if (!signal.aborted) setContigsLoading(false)
      }
    })()

    return () => controller.abort()
  }, [assemblyAcc, includeEmpty])

  return (
    <main className="w-full mx-auto px-4 py-4 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Genome Details</h1>
          <p className="text-sm text-muted-foreground">
            Assembly <span className="font-mono">{assemblyAcc || 'unknown'}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/genomes" className="px-3 py-2 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-secondary/40 transition-colors text-sm">
            Back to genomes
          </Link>
          <Link href="/table" className="px-3 py-2 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-secondary/40 transition-colors text-sm">
            Back to proteins
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <section className="bg-card rounded border border-primary/20 p-4 space-y-4">
        {loading ? (
          <div className="text-sm text-muted-foreground">Loading genome details…</div>
        ) : genome ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded border border-border p-4 space-y-3">
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Assembly accession</div>
                <div className="font-mono text-lg break-all">{genome.assembly_accession}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">NCBI assembly</div>
                {genome.ncbi_url ? (
                  <a className="text-primary underline-offset-4 hover:underline break-all" href={genome.ncbi_url} target="_blank" rel="noreferrer">
                    {genome.ncbi_url}
                  </a>
                ) : (
                  <div className="text-sm text-muted-foreground">Not available</div>
                )}
              </div>
            </div>

            <div className="rounded border border-border p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-3">Assembly summary</div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <div className="text-muted-foreground">Total contigs</div>
                  <div className="font-medium">{formatNumber(genome.n_contigs_total)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">MCR contigs</div>
                  <div className="font-medium">{formatNumber(genome.n_contigs_mcr)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Co-occurrence contigs</div>
                  <div className="font-medium">{formatNumber(genome.n_contigs_coex)}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Environment</div>
                  <div className="font-medium">{genome.annotated_environment || '-'}</div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">Genome not found.</div>
        )}
      </section>

      <section className="bg-card rounded border border-primary/20 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Contigs &amp; gene hits</h2>
            <p className="text-xs text-muted-foreground">
              Genes are annotated by AMRFinderPlus (AMR), MetGeneDB and MetHMM (metal-resistance), plus mcr genes themselves; other CDS on the contig are not currently ingested.
              The <span className="font-mono">gene</span> column shows the unified label; per-tool metrics (identity / coverage / e-value / bitscore) and the AMR class are shown alongside.
              Δ idx / Δ bp are signed relative to the nearest mcr gene on the same contig (negative = upstream).
              Contig-level mobility (geNomad, MOBsuite, MGE and transposon predictions) is shown in each contig header.
              {totalContigs != null && !includeEmpty
                ? ` Showing contigs with hits only (${contigs?.length ?? 0} of ${totalContigs}).`
                : null}
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeEmpty}
              onChange={(e) => setIncludeEmpty(e.target.checked)}
            />
            Show all contigs (including those without hits)
          </label>
        </div>

        {contigsError && (
          <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
            {contigsError}
          </div>
        )}

        {/* Keep ContigList mounted across reloads (e.g. toggling "show all
            contigs") so the user's manual expand/collapse state is preserved
            instead of snapping back open on every refetch. */}
        {contigsLoading && (
          <div className="text-sm text-muted-foreground">Loading contigs…</div>
        )}
        {contigs ? (
          <ContigList contigs={contigs} assemblyKey={assemblyAcc} />
        ) : null}
      </section>
    </main>
  )
}