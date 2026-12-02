'use client'

import * as React from 'react'
import { ExternalLink } from '@/components/ui/external-link'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import BackLink from '@/app/components/BackLink'
import { SequenceBlock } from '@/components/ui/sequence-block'
import ContigList, { type ContigWithHits } from '@/app/genomes/[assembly_accession]/ContigList'

// NCBI keeps each accession class under its own path.
const ncbi = {
  protein: (acc: string) => `https://www.ncbi.nlm.nih.gov/protein/${encodeURIComponent(acc)}`,
  nuccore: (acc: string) => `https://www.ncbi.nlm.nih.gov/nuccore/${encodeURIComponent(acc)}`,
  // The Identical Protein Group is the page that explains why one accession
  // stands for thousands of records, so it is the right destination for the
  // count rather than the protein page.
  ipg: (acc: string) => `https://www.ncbi.nlm.nih.gov/ipg/?term=${encodeURIComponent(acc)}`,
}

/**
 * One labelled value.
 *
 * Fields were laid out as a single grid of equal boxes three columns wide, so
 * where a pair landed relative to the column count decided whether it read as a
 * pair: closest pident and closest qcov, which are one measurement in two
 * numbers, could be split across rows. They are grouped into sections instead,
 * and each section sets its own width.
 */
function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`rounded border border-border p-3 ${wide ? 'sm:col-span-2 lg:col-span-4' : ''}`}>
      <div className="text-xs tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="mt-0.5 font-medium wrap-break-word">{children}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold text-foreground">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </div>
  )
}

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
  const contigAcc = protein?.src_nucleotide_accession ? String(protein.src_nucleotide_accession) : ''

  // The contig carrying this mcr gene, with the genes around it. Fetched by the
  // contig itself, so records deposited without an assembly get a map too.
  const [contig, setContig] = React.useState<ContigWithHits | null>(null)
  const [loadingContig, setLoadingContig] = React.useState(false)
  React.useEffect(() => {
    setContig(null)
    if (!contigAcc) return
    const controller = new AbortController()
    setLoadingContig(true)
    fetch(`/api/contigs/${encodeURIComponent(contigAcc)}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => { if (!controller.signal.aborted) setContig(p?.contig ?? null) })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoadingContig(false) })
    return () => controller.abort()
  }, [contigAcc])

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

  return (
    <main className="w-full mx-auto px-4 py-4 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Protein Details</h1>
          <p className="text-sm text-muted-foreground">
            Protein <span className="font-mono">{proteinAcc || 'unknown'}</span>
          </p>
        </div>
        <BackLink fallbackHref="/table" fallbackLabel="Back to table" />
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
            <Section title="The gene">
              <Field label="MCRDB ID">{formatValue(protein.mcrdb_id)}</Field>
              <Field label="Family">{formatValue(protein.src_mcr_family)}</Field>
              <Field label="Subfamily">{formatValue(protein.src_mcr_subfamily)}</Field>
              <Field label="Product name">{formatValue(protein.src_product_name)}</Field>
            </Section>

            <Section title="Our closest-reference call">
              <Field label="Closest family">{formatValue(protein.mcrdb_closest_family)}</Field>
              <Field label="Closest subfamily">{formatValue(protein.mcrdb_closest_subfamily)}</Field>
              <Field label="Identity">
                {protein.mcrdb_closest_pident == null ? '-' : `${protein.mcrdb_closest_pident}%`}
              </Field>
              <Field label="Query coverage">
                {protein.mcrdb_closest_qcov == null ? '-' : `${protein.mcrdb_closest_qcov}%`}
              </Field>
            </Section>

            <Section title="Metadata">
              <Field label="Organism">
                <span className="italic">{formatValue(protein.src_organism)}</span>
              </Field>
              <Field label="Strain">{formatValue(protein.src_strain)}</Field>
              <Field label="Country">{formatValue(protein.src_country)}</Field>
              <Field label="Collection year">{formatValue(protein.mcrdb_collection_year)}</Field>
              <Field label="Host">{formatValue(protein.mcrdb_host_common)}</Field>
              <Field label="Host (species)">{formatValue(protein.mcrdb_host_scientific)}</Field>
              <Field label="Environment">{formatValue(protein.mcrdb_environment)}</Field>
              <Field label="Collection date">{formatValue(protein.mcrdb_collection_date_iso)}</Field>
              <Field label="Isolation source" wide>{formatValue(protein.src_isolation_source)}</Field>
              <Field label="Host, verbatim from the submission" wide>{formatValue(protein.src_host)}</Field>
            </Section>

            <Section title="Accessions">
              <Field label="Protein">
                {formatValue(protein.src_protein_accession) === '-' ? '-' : (
                  <ExternalLink className="font-mono break-all" href={ncbi.protein(String(protein.src_protein_accession))}>
                    {String(protein.src_protein_accession)}
                  </ExternalLink>
                )}
              </Field>
              {/* The nucleotide accession is a contig we hold, so it gets both
                  destinations: ours, opened on that contig rather than on the
                  assembly's first, and NCBI's. Reaching a contig only by way of
                  its assembly and then finding it among the others was the long
                  way round. */}
              <Field label="Nucleotide (contig)">
                {formatValue(protein.src_nucleotide_accession) === '-' ? '-' : (
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    {assemblyAcc ? (
                      <Link
                        className="font-mono text-primary underline-offset-4 hover:underline break-all"
                        href={`/genomes/${encodeURIComponent(assemblyAcc)}?contig=${encodeURIComponent(String(protein.src_nucleotide_accession))}`}
                      >
                        {String(protein.src_nucleotide_accession)}
                      </Link>
                    ) : (
                      <a className="font-mono text-primary underline-offset-4 hover:underline break-all" href="#contig">
                        {String(protein.src_nucleotide_accession)}
                      </a>
                    )}
                    <ExternalLink className="text-xs font-normal" href={ncbi.nuccore(String(protein.src_nucleotide_accession))}>
                      NCBI
                    </ExternalLink>
                  </span>
                )}
              </Field>
              <Field label="Assembly">
                {formatValue(protein.src_assembly_accession) === '-' ? '-' : (
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <Link className="font-mono text-primary underline-offset-4 hover:underline break-all" href={`/genomes/${encodeURIComponent(String(protein.src_assembly_accession))}`}>
                      {String(protein.src_assembly_accession)}
                    </Link>
                    <ExternalLink className="text-xs font-normal" href={genome?.ncbi_url ?? `https://www.ncbi.nlm.nih.gov/datasets/genome/${encodeURIComponent(String(protein.src_assembly_accession))}/`}>
                      NCBI
                    </ExternalLink>
                  </span>
                )}
              </Field>
              {/* A protein accession always belongs to an Identical Protein
                  Group, whether or not our own set happens to hold more than one
                  record for it, so the link is unconditional and only the count
                  beside it depends on what we hold. */}
              {formatValue(protein.src_protein_accession) !== '-' ? (
                <Field label="Identical proteins" wide>
                  {Number(protein.mcrdb_records_with_this_accession) > 1 ? (
                    <>
                      <span className="tabular-nums">
                        {Number(protein.mcrdb_records_with_this_accession).toLocaleString('en-US')}
                      </span>{' '}
                      <span className="font-normal text-muted-foreground">records here carry this same protein, one per genome.</span>{' '}
                      <Link
                        className="font-normal text-primary underline-offset-4 hover:underline"
                        href={`/table?accession=${encodeURIComponent(String(protein.src_protein_accession))}`}
                      >
                        Show them in the table
                      </Link>
                      <span className="font-normal text-muted-foreground"> · </span>
                    </>
                  ) : (
                    <span className="font-normal text-muted-foreground">
                      This protein appears on one record here.{' '}
                    </span>
                  )}
                  <ExternalLink className="font-normal" href={ncbi.ipg(String(protein.src_protein_accession))}>
                    Identical Protein Group at NCBI
                  </ExternalLink>
                </Field>
              ) : null}
            </Section>

            <div className="grid gap-4 md:grid-cols-2">
              <SequenceBlock label="Protein sequence" sequence={protein.src_protein_sequence} />
              <SequenceBlock label="Query sequence" sequence={protein.mcrdb_query_sequence} />
            </div>

            <div id="contig" className="rounded border border-border p-4 space-y-3 scroll-mt-4">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">The contig and the genes around this mcr</div>
              {loadingContig ? (
                <div className="text-sm text-muted-foreground">Loading the gene map…</div>
              ) : contig ? (
                <ContigList contigs={[contig]} assemblyKey={contig.contig_id} focusContig={contig.contig_id} scrollToFocus={false} />
              ) : (
                <div className="text-sm text-muted-foreground">No gene map is available for this contig.</div>
              )}
              {/* The rest of the assembly, in one line: the contig above is the
                  part of it this record is about. */}
              {assemblyAcc && genome ? (
                <div className="text-sm text-muted-foreground">
                  The assembly has {formatValue(genome.n_contigs_total)} contigs, {formatValue(genome.n_contigs_mcr)} carrying mcr
                  and {formatValue(genome.n_contigs_coex)} co-occurrence contigs.{' '}
                  <Link className="text-primary underline-offset-4 hover:underline" href={`/genomes/${encodeURIComponent(assemblyAcc)}`}>
                    Open the assembly
                  </Link>
                </div>
              ) : loadingGenome ? (
                <div className="text-sm text-muted-foreground">Loading genome summary…</div>
              ) : null}
            </div>
          </>
        ) : (
          <div className="text-sm text-muted-foreground">Protein not found.</div>
        )}
      </section>
    </main>
  )
}