'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@/components/ui/accordion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export type MgeElement = {
  mge_id?: string | null
  mge_type?: string | null
  mge_subtype?: string | null
  start?: string | number | null
  end?: string | number | null
  pident?: string | number | null
}

export type TncompElement = {
  name?: string | null
  transposon?: string | null
  family?: string | null
  class?: string | null
  start?: number | null
  end?: number | null
  pident?: number | null
}

export type ContigHit = {
  hit_uid: string
  contig_id: string
  protein_accession: string | null
  protein_key: string | null
  gene_label: string | null
  tool: string | null
  hit_start: number | null
  hit_end: number | null
  gene_idx: number | null
  is_mcr: number | null
  is_arg: number | null
  is_mrg: number | null
  dist_to_nearest_mcr_idx: number | null
  dist_to_nearest_mcr_bp: number | null
  mcr_family: string | null
  mcr_subfamily: string | null
  closest_family: string | null
  closest_subfamily: string | null
  amr_gene: string | null
  amr_pident: number | null
  amr_qcov: number | null
  amr_type: string | null
  amr_class: string | null
  amr_subclass: string | null
  metgene_gene: string | null
  metgene_fident: number | null
  metgene_qcov: number | null
  metgene_evalue: number | null
  metgene_bitscore: number | null
  methmm_gene: string | null
  methmm_evalue: number | null
  methmm_bitscore: number | null
  genomad_classification: string | null
}

export type ContigWithHits = {
  contig_id: string
  nuc_core: string | null
  contig_class: string | null
  has_mcr: number | null
  mcr_genes_count: number | null
  genomad_classification: string | null
  genomad_chromosome_score: number | null
  genomad_plasmid_score: number | null
  genomad_virus_score: number | null
  mob_molecule_type: string | null
  mob_primary_cluster: string | null
  mob_secondary_cluster: string | null
  mob_rep_type: string | null
  mob_relaxase_type: string | null
  mob_mpf_type: string | null
  mob_predicted_mobility: string | null
  mob_mash_neighbor: string | null
  mge_elements: MgeElement[]
  tncomp_elements: TncompElement[]
  hits: ContigHit[]
}

function fmt(value: any) {
  if (value === null || value === undefined || value === '') return '-'
  return String(value)
}

function fmtNum(value: number | null | undefined, digits = 2) {
  if (value === null || value === undefined) return '-'
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return Number.isInteger(n) ? String(n) : n.toFixed(digits)
}

function fmtExp(value: number | null | undefined) {
  if (value === null || value === undefined) return '-'
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return n.toExponential(1)
}

function fmtSigned(value: number | null | undefined) {
  if (value === null || value === undefined) return '-'
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  if (n > 0) return `+${n}`
  if (n < 0) return `-${Math.abs(n)}`
  return '0'
}

function signedClass(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  const n = Number(value)
  if (n > 0) return 'text-emerald-600 dark:text-emerald-400'
  if (n < 0) return 'text-rose-600 dark:text-rose-400'
  return 'text-muted-foreground'
}

function geneClass(hit: ContigHit) {
  if (hit.is_mcr) return { label: 'mcr', className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' }
  if (hit.is_arg) return { label: 'arg', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' }
  if (hit.is_mrg) return { label: 'mrg', className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' }
  return { label: '-', className: 'bg-muted text-muted-foreground border-border' }
}

// Unified per-hit metrics, coalesced across the tool that produced the hit.
// NOTE on scale: AMRFinder reports identity/coverage on a 0-100 scale, while
// MetGeneDB (mmseqs fident/qcov) reports them as 0-1 fractions - normalise the
// MetGeneDB values to percent so the "id % / qcov %" columns are consistent.
function hitIdentity(h: ContigHit) {
  if (h.amr_pident != null) return h.amr_pident
  if (h.metgene_fident != null) return h.metgene_fident * 100
  return null
}
function hitQcov(h: ContigHit) {
  if (h.amr_qcov != null) return h.amr_qcov
  if (h.metgene_qcov != null) return h.metgene_qcov * 100
  return null
}
function hitEvalue(h: ContigHit) {
  return h.metgene_evalue ?? h.methmm_evalue ?? null
}
function hitBitscore(h: ContigHit) {
  return h.metgene_bitscore ?? h.methmm_bitscore ?? null
}

// Tooltip for the gene label: show the richest available context.
function geneTitle(h: ContigHit) {
  if (h.is_mcr) {
    const fam = h.closest_subfamily || h.mcr_subfamily || h.closest_family || h.mcr_family
    return fam ? `mcr lineage: ${fam}` : 'mcr gene'
  }
  if (h.amr_gene) {
    const bits = [h.amr_gene, h.amr_type, h.amr_class, h.amr_subclass].filter(Boolean)
    return bits.join(' · ')
  }
  return h.metgene_gene || h.methmm_gene || ''
}

function Badge({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className="text-xs px-2 py-0.5 rounded border bg-muted text-muted-foreground">
      {children}
    </span>
  )
}

export default function ContigList({ contigs, assemblyKey }: { contigs: ContigWithHits[]; assemblyKey?: string }) {
  const firstId = contigs[0]?.contig_id
  // Controlled open state: auto-open the first contig only when the assembly
  // changes - NOT on every contigs update (e.g. toggling "show all contigs"),
  // so the user's manual expand/collapse is preserved.
  const [open, setOpen] = React.useState<string[]>(firstId ? [firstId] : [])
  React.useEffect(() => {
    setOpen(firstId ? [firstId] : [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assemblyKey])

  if (contigs.length === 0) {
    return <div className="text-sm text-muted-foreground">No contigs recorded for this assembly.</div>
  }

  return (
    <Accordion type="multiple" value={open} onValueChange={setOpen} className="w-full">
      {contigs.map((c) => {
        const nArg = c.hits.filter((h) => h.is_arg).length
        const nMrg = c.hits.filter((h) => h.is_mrg).length
        const nMge = c.mge_elements?.length ?? 0
        const nTn = c.tncomp_elements?.length ?? 0
        return (
        <AccordionItem key={c.contig_id} value={c.contig_id} className="border rounded-md mb-2 bg-card">
          <AccordionTrigger className="px-3 py-2 hover:no-underline">
            <div className="flex flex-1 flex-wrap items-center gap-2 text-left">
              <span className="font-mono text-sm break-all">{c.contig_id}</span>
              {c.contig_class && <Badge>{c.contig_class}</Badge>}
              {c.genomad_classification && <Badge title="geNomad classification">geNomad: {c.genomad_classification}</Badge>}
              {c.mob_predicted_mobility && <Badge title="MOBsuite predicted mobility">mob: {c.mob_predicted_mobility}</Badge>}
              {c.has_mcr ? (
                <span className="text-xs px-2 py-0.5 rounded border bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30">
                  mcr×{c.mcr_genes_count ?? 1}
                </span>
              ) : null}
              {nArg > 0 && <span className="text-xs px-2 py-0.5 rounded border bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">arg×{nArg}</span>}
              {nMrg > 0 && <span className="text-xs px-2 py-0.5 rounded border bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30">mrg×{nMrg}</span>}
              {nMge > 0 && <Badge title="MOBsuite MGE elements">MGE×{nMge}</Badge>}
              {nTn > 0 && <Badge title="TnComp transposon hits">Tn×{nTn}</Badge>}
              <span className="ml-auto text-xs text-muted-foreground">{c.hits.length} genes</span>
            </div>
          </AccordionTrigger>

          <AccordionContent className="px-3 pb-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-muted-foreground mb-3">
              <div><span className="font-medium text-foreground">nuc_core:</span> {fmt(c.nuc_core)}</div>
              <div><span className="font-medium text-foreground">chromosome:</span> {fmtNum(c.genomad_chromosome_score, 3)}</div>
              <div><span className="font-medium text-foreground">plasmid:</span> {fmtNum(c.genomad_plasmid_score, 3)}</div>
              <div><span className="font-medium text-foreground">virus:</span> {fmtNum(c.genomad_virus_score, 3)}</div>
            </div>

            {/* MOBsuite mobility typing */}
            {(c.mob_molecule_type || c.mob_primary_cluster || c.mob_rep_type || c.mob_relaxase_type || c.mob_mpf_type || c.mob_mash_neighbor) && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-muted-foreground mb-3 rounded border border-border p-2">
                <div className="md:col-span-4 font-medium text-foreground">MOBsuite</div>
                <div><span className="font-medium text-foreground">molecule:</span> {fmt(c.mob_molecule_type)}</div>
                <div><span className="font-medium text-foreground">primary cluster:</span> {fmt(c.mob_primary_cluster)}</div>
                <div><span className="font-medium text-foreground">secondary cluster:</span> {fmt(c.mob_secondary_cluster)}</div>
                <div><span className="font-medium text-foreground">rep type:</span> {fmt(c.mob_rep_type)}</div>
                <div><span className="font-medium text-foreground">relaxase:</span> {fmt(c.mob_relaxase_type)}</div>
                <div><span className="font-medium text-foreground">mpf:</span> {fmt(c.mob_mpf_type)}</div>
                <div className="md:col-span-2 truncate" title={c.mob_mash_neighbor ?? ''}><span className="font-medium text-foreground">mash neighbor:</span> {fmt(c.mob_mash_neighbor)}</div>
              </div>
            )}

            {/* MGE elements (MOBsuite mge.report) */}
            {nMge > 0 && (
              <div className="mb-3 overflow-x-auto rounded border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead colSpan={5} className="text-xs">MGE elements (MOBsuite)</TableHead>
                    </TableRow>
                    <TableRow>
                      <TableHead>id</TableHead>
                      <TableHead>type</TableHead>
                      <TableHead>subtype</TableHead>
                      <TableHead className="text-right">start-end</TableHead>
                      <TableHead className="text-right">pident</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.mge_elements.map((m, i) => (
                      <TableRow key={`${c.contig_id}-mge-${i}`}>
                        <TableCell className="font-mono text-xs">{fmt(m.mge_id)}</TableCell>
                        <TableCell>{fmt(m.mge_type)}</TableCell>
                        <TableCell>{fmt(m.mge_subtype)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmt(m.start)}-{fmt(m.end)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmt(m.pident)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {/* Transposons (TnComp) */}
            {nTn > 0 && (
              <div className="mb-3 overflow-x-auto rounded border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead colSpan={5} className="text-xs">Transposons (TnComp)</TableHead>
                    </TableRow>
                    <TableRow>
                      <TableHead>name</TableHead>
                      <TableHead>transposon</TableHead>
                      <TableHead>family / class</TableHead>
                      <TableHead className="text-right">start-end</TableHead>
                      <TableHead className="text-right">pident</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.tncomp_elements.map((t, i) => (
                      <TableRow key={`${c.contig_id}-tn-${i}`}>
                        <TableCell className="font-mono text-xs">{fmt(t.name)}</TableCell>
                        <TableCell>{fmt(t.transposon)}</TableCell>
                        <TableCell>{[t.family, t.class].filter(Boolean).join(' / ') || '-'}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmt(t.start)}-{fmt(t.end)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(t.pident, 1)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {c.hits.length === 0 ? (
              <div className="text-sm text-muted-foreground">No hits on this contig.</div>
            ) : (
              <div className="overflow-x-auto rounded border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">idx</TableHead>
                      <TableHead>class</TableHead>
                      <TableHead>Gene</TableHead>
                      <TableHead>AMR class</TableHead>
                      <TableHead>Protein</TableHead>
                      <TableHead>Tool</TableHead>
                      <TableHead className="text-right">Start</TableHead>
                      <TableHead className="text-right">End</TableHead>
                      <TableHead className="text-right" title="Signed gene-index distance to the nearest mcr on this contig (negative = upstream).">Δ idx → mcr</TableHead>
                      <TableHead className="text-right" title="Signed bp distance between gene midpoints (negative = upstream).">Δ bp → mcr</TableHead>
                      <TableHead className="text-right" title="AMRFinder identity % or MetGeneDB fident %.">id %</TableHead>
                      <TableHead className="text-right" title="AMRFinder / MetGeneDB query coverage %.">qcov %</TableHead>
                      <TableHead className="text-right" title="MetGeneDB / MetHMM e-value.">e-value</TableHead>
                      <TableHead className="text-right" title="MetGeneDB / MetHMM bitscore.">bitscore</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.hits.map((h) => {
                      const cls = geneClass(h)
                      return (
                        <TableRow key={h.hit_uid}>
                          <TableCell className="text-xs font-mono">{fmt(h.gene_idx)}</TableCell>
                          <TableCell>
                            <span className={`text-xs px-2 py-0.5 rounded border ${cls.className}`}>{cls.label}</span>
                          </TableCell>
                          <TableCell className="font-medium" title={geneTitle(h)}>{fmt(h.gene_label)}</TableCell>
                          <TableCell className="text-xs" title={h.amr_subclass ?? ''}>
                            {h.amr_class ? fmt(h.amr_class) : '-'}
                          </TableCell>
                          <TableCell>
                            {h.protein_accession ? (
                              <Link
                                className="text-primary underline-offset-4 hover:underline font-mono text-xs"
                                href={`/proteins/${encodeURIComponent(h.protein_key || h.protein_accession)}`}
                                title={h.protein_key || undefined}
                              >
                                {h.protein_accession}
                              </Link>
                            ) : '-'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{fmt(h.tool)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmt(h.hit_start)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmt(h.hit_end)}</TableCell>
                          <TableCell className={`text-right tabular-nums ${signedClass(h.dist_to_nearest_mcr_idx)}`}>{fmtSigned(h.dist_to_nearest_mcr_idx)}</TableCell>
                          <TableCell className={`text-right tabular-nums ${signedClass(h.dist_to_nearest_mcr_bp)}`}>{fmtSigned(h.dist_to_nearest_mcr_bp)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtNum(hitIdentity(h), 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtNum(hitQcov(h), 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtExp(hitEvalue(h))}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtNum(hitBitscore(h), 1)}</TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </AccordionContent>
        </AccordionItem>
        )
      })}
    </Accordion>
  )
}
