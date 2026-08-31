'use client'

import * as React from 'react'
import { ExternalLink } from '@/components/ui/external-link'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import BackLink from '@/app/components/BackLink'

type ProteinRow = Record<string, any>
type GenomeRow = {
  assembly_accession: string
  ncbi_url: string | null
  n_contigs_total: number | null
  n_contigs_mcr: number | null
  n_contigs_coex: number | null
}

function readParam(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value
  return raw ? decodeURIComponent(raw) : ''
}

function formatValue(value: any) {
  if (value === null || value === undefined || value === '') return '-'
  return String(value)
}

function renderSequence(value: any) {
  const text = formatValue(value)
  if (text === '-') return text
  if (text.length <= 120) return text
  return `${text.slice(0, 120)}…`
}

export default function ProteinDetailsPage() {
  const params = useParams<{ protein_accession?: string | string[] }>()
  const proteinAcc = readParam(params?.protein_accession)

  const [protein, setProtein] = React.useState<ProteinRow | null>(null)
  const [genome, setGenome] = React.useState<GenomeRow | null>(null)
  const [loadingProtein, setLoadingProtein] = React.useState(true)
  const [loadingGenome, setLoadingGenome] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!proteinAcc) {
      setProtein(null)
      setLoadingProtein(false)
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    ;(async () => {
      try {
        setLoadingProtein(true)
        setError(null)
        setGenome(null)

        const response = await fetch(`/api/proteins/${encodeURIComponent(proteinAcc)}`, { signal, cache: 'no-store' })

        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return

        setProtein(payload)
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setError('Unable to load protein details.')
        setProtein(null)
      } finally {
        if (!signal.aborted) setLoadingProtein(false)
      }
    })()

    return () => controller.abort()
  }, [proteinAcc])

  const assemblyAcc = protein?.src_assembly_accession ? String(protein.src_assembly_accession) : ''

  React.useEffect(() => {
    if (!assemblyAcc) {
      setGenome(null)
      setLoadingGenome(false)
      return
    }

    const controller = new AbortController()
    const { signal } = controller

    ;(async () => {
      try {
        setLoadingGenome(true)

        const response = await fetch(`/api/genomes/${encodeURIComponent(assemblyAcc)}`, { signal, cache: 'no-store' })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = await response.json()
        if (signal.aborted) return
        setGenome(payload)
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setGenome(null)
      } finally {
        if (!signal.aborted) setLoadingGenome(false)
      }
    })()

    return () => controller.abort()
  }, [assemblyAcc])

  const summaryFields = protein
    ? [
        ['MCRDB ID', protein.mcrdb_id],
        ['MCR family', protein.src_mcr_family],
        ['MCR subfamily', protein.src_mcr_subfamily],
        ['Closest family', protein.mcrdb_closest_family],
        ['Closest subfamily', protein.mcrdb_closest_subfamily],
        ['Closest pident', protein.mcrdb_closest_pident],
        ['Closest qcov', protein.mcrdb_closest_qcov],
        ['Environment', protein.mcrdb_environment],
        ['Host', protein.mcrdb_host_common],
        ['Host group', protein.mcrdb_host_group],
        ['Host (species)', protein.mcrdb_host_scientific],
        ['Collection year', protein.mcrdb_collection_year],
        ['Collection date', protein.mcrdb_collection_date_iso],
        ['Organism', protein.src_organism],
        ['Strain', protein.src_strain],
        ['Country', protein.src_country],
        ['Isolation source', protein.src_isolation_source],
        ['Source protein accession', protein.src_protein_accession],
        // A RefSeq WP_ accession names a protein, not a locus, so the same one
        // can sit on thousands of genomes. Say so rather than showing one of
        // them as though it were the only one.
        ...(Number(protein.mcrdb_records_with_this_accession) > 1
          ? [['Records sharing this accession',
              `${Number(protein.mcrdb_records_with_this_accession).toLocaleString('en-US')}, one per genome carrying an identical protein`] as [string, string]]
          : []),
        ['Nucleotide accession', protein.src_nucleotide_accession],
        ['Assembly accession', protein.src_assembly_accession],
        ['Raw host (NCBI)', protein.src_host],
      ]
    : []

  return (
    <main className="w-full mx-auto px-4 py-4 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Protein Details</h1>
          <p className="text-sm text-muted-foreground">
            Protein <span className="font-mono">{proteinAcc || 'unknown'}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BackLink fallbackHref="/table" fallbackLabel="Back to table" />
          <Link href="/genomes" className="px-3 py-2 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-secondary/40 transition-colors text-sm">
            Genomes
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <section className="bg-card rounded border border-primary/20 p-4 space-y-4">
        {loadingProtein ? (
          <div className="text-sm text-muted-foreground">Loading protein details…</div>
        ) : protein ? (
          <>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {summaryFields.map(([label, value]) => (
                <div key={label} className="rounded border border-border p-3">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
                  {label === 'Assembly accession' && formatValue(value) !== '-' ? (
                    <Link className="font-mono text-primary underline-offset-4 hover:underline break-all" href={`/genomes/${encodeURIComponent(String(value))}`}>
                      {String(value)}
                    </Link>
                  ) : (
                    <div className="font-medium wrap-break-word">{formatValue(value)}</div>
                  )}
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded border border-border p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground mb-3">Protein sequence</div>
                <div className="font-mono text-xs leading-5 break-all whitespace-pre-wrap">{renderSequence(protein.src_protein_sequence)}</div>
              </div>
              <div className="rounded border border-border p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground mb-3">Query sequence</div>
                <div className="font-mono text-xs leading-5 break-all whitespace-pre-wrap">{renderSequence(protein.mcrdb_query_sequence)}</div>
              </div>
            </div>

            <div className="rounded border border-border p-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-3">Associated Assembly / Genome</div>
              {assemblyAcc ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link className="font-mono text-primary underline-offset-4 hover:underline break-all" href={`/genomes/${encodeURIComponent(assemblyAcc)}`}>
                      {assemblyAcc}
                    </Link>
                    {genome?.ncbi_url ? (
                      <ExternalLink className="text-sm break-all" href={genome.ncbi_url}>
                        NCBI assembly
                      </ExternalLink>
                    ) : null}
                  </div>

                  {loadingGenome ? (
                    <div className="text-sm text-muted-foreground">Loading genome summary…</div>
                  ) : genome ? (
                    <div className="grid gap-3 md:grid-cols-3 text-sm">
                      <div className="rounded border border-border p-3">
                        <div className="text-muted-foreground">Total contigs</div>
                        <div className="font-medium">{formatValue(genome.n_contigs_total)}</div>
                      </div>
                      <div className="rounded border border-border p-3">
                        <div className="text-muted-foreground">MCR contigs</div>
                        <div className="font-medium">{formatValue(genome.n_contigs_mcr)}</div>
                      </div>
                      <div className="rounded border border-border p-3">
                        <div className="text-muted-foreground">Co-occurrence contigs</div>
                        <div className="font-medium">{formatValue(genome.n_contigs_coex)}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">Genome details unavailable.</div>
                  )}
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">No assembly accession is attached to this protein.</div>
              )}
            </div>
          </>
        ) : (
          <div className="text-sm text-muted-foreground">Protein not found.</div>
        )}
      </section>
    </main>
  )
}