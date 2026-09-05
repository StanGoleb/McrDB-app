'use client'

import * as React from 'react'
import { NEIGHBOURHOOD_FLANK_BP, kb } from '@/lib/constants'
import { ExternalLink } from '@/components/ui/external-link'
import Link from 'next/link'
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'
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
  // eggNOG: what family the gene belongs to and what that family does. The
  // GenBank product says what the depositor called it, which for a neighbour is
  // often "hypothetical protein".
  cog?: string | null
  cog_description?: string | null
  eggnog_name?: string | null
  eggnog_description?: string | null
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
  length: number | null
  contig_class: string | null
  has_mcr: number | null
  mcr_genes_count: number | null
  genomad_classification: string | null
  genomad_chromosome_score: number | null
  genomad_plasmid_score: number | null
  genomad_virus_score: number | null
  mob_rep_type: string | null
  mob_relaxase_type: string | null
  mob_mpf_type: string | null
  mge_elements: MgeElement[]
  tncomp_elements: TncompElement[]
  neighborhood_group: number | null
  islands: IslandSpan[]
  has_clinker: boolean
  hits: ContigHit[]
}

export type IslandSpan = { start: number; end: number }

// --- formatting helpers ----------------------------------------------------

function fmt(value: any) {
  if (value === null || value === undefined || value === '') return '-'
  return String(value)
}

// MOBsuite ships a predicted_mobility column, but it came back empty for every
// contig in this build while the relaxase and MPF typings it derives that column
// from are present. Apply MOBsuite's own rule instead of showing a blank field:
// a relaxase plus a mate-pair formation system means the element can transfer
// itself, a relaxase alone means it needs a helper, neither means it stays put.
function mobility(c: { mob_relaxase_type: string | null; mob_mpf_type: string | null }) {
  const relaxase = !!c.mob_relaxase_type?.trim()
  const mpf = !!c.mob_mpf_type?.trim()
  if (relaxase && mpf) return 'conjugative'
  if (relaxase) return 'mobilizable'
  return 'non-mobilizable'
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

function fmtBp(value: number) {
  return value.toLocaleString('en-US')
}

// Inclusive gene length in bp from the absolute contig coordinates.
function geneLen(h: ContigHit): number | null {
  if (h.hit_start == null || h.hit_end == null) return null
  const a = Number(h.hit_start)
  const b = Number(h.hit_end)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  return Math.abs(b - a) + 1
}

function fmtLen(start: number | null | undefined, end: number | null | undefined) {
  if (start == null || end == null) return '-'
  const a = Number(start)
  const b = Number(end)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '-'
  return String(Math.abs(b - a) + 1)
}

function signedClass(value: number | null | undefined) {
  if (value == null || !Number.isFinite(Number(value))) return ''
  const n = Number(value)
  if (n > 0) return 'text-emerald-600 dark:text-emerald-400'
  if (n < 0) return 'text-rose-600 dark:text-rose-400'
  return 'text-muted-foreground'
}

type GeneClass = 'mcr' | 'arg' | 'mrg' | 'other'
function geneKind(h: ContigHit): GeneClass {
  if (h.is_mcr) return 'mcr'
  if (h.is_arg) return 'arg'
  if (h.is_mrg) return 'mrg'
  return 'other'
}
function classRank(h: ContigHit) {
  return { mcr: 0, arg: 1, mrg: 2, other: 3 }[geneKind(h)]
}

const CLASS_BADGE: Record<GeneClass, string> = {
  mcr: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  arg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  mrg: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  other: 'bg-muted text-muted-foreground border-border',
}

// A single hit can be BOTH arg and mrg (metal+antibiotic resistance), so return
// every class that applies. mcr is exclusive, arg/mrg can co-occur.
function geneClasses(h: ContigHit): GeneClass[] {
  if (h.is_mcr) return ['mcr']
  const out: GeneClass[] = []
  if (h.is_arg) out.push('arg')
  if (h.is_mrg) out.push('mrg')
  return out.length ? out : ['other']
}

// Solid fill colours for the gene-map track.
const TRACK_FILL: Record<GeneClass, string> = {
  mcr: 'bg-rose-500',
  arg: 'bg-amber-500',
  mrg: 'bg-sky-500',
  other: 'bg-slate-400 dark:bg-slate-500',
}

// Unified per-hit metrics, coalesced across the tool that produced the hit.
// AMRFinder reports identity/coverage on 0-100; MetGeneDB (mmseqs) reports 0-1
// fractions - normalise those to percent so the columns stay consistent.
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

function LegendDot({ fill, label }: { fill: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`inline-block size-2.5 rounded-sm ${fill}`} />
      {label}
    </span>
  )
}

// --- gene map (graphical contig view) --------------------------------------

const MGE_FILL = 'bg-violet-500'
const TN_FILL = 'bg-teal-500'

function toSpan(start: any, end: any): { s: number; e: number } | null {
  const a = Number(start)
  const b = Number(end)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  return { s: Math.min(a, b), e: Math.max(a, b) }
}

// Round bp range to a "nice" tick step for the ruler.
function niceStep(range: number, target = 6) {
  const raw = Math.max(range / target, 1)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const n = raw / mag
  const step = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10
  return step * mag
}

type MapFeature = {
  kind: GeneClass | 'mge' | 'tn'
  lane: 'gene' | 'mge' | 'tn'
  s: number
  e: number
  key: string
  tip: string[]
  classes?: GeneClass[]
}

// Interactive schematic of the annotated features by real contig coordinates:
// genes on the centre line, MGE elements above, transposons below. Drag across
// the track to zoom into a bp range; a ruler shows positions and hovering a
// feature shows its details. Only annotated genes are ingested, so the window
// is the "annotated footprint", not the full contig (true length is not stored).
function GeneMap({ hits, mge, tncomp, contigLength, neighborhood, islands }: { hits: ContigHit[]; mge: MgeElement[]; tncomp: TncompElement[]; contigLength?: number | null; neighborhood?: { key: string; groupId: number | null; hasClinker: boolean } | null; islands?: IslandSpan[] }) {
  const features = React.useMemo<MapFeature[]>(() => {
    const out: MapFeature[] = []
    for (const h of hits) {
      if (h.hit_start == null || h.hit_end == null) continue
      const s = Math.min(Number(h.hit_start), Number(h.hit_end))
      const e = Math.max(Number(h.hit_start), Number(h.hit_end))
      const kind = geneKind(h)
      const cls = geneClasses(h)
      const dist = !h.is_mcr && h.dist_to_nearest_mcr_bp != null ? `${fmtSigned(h.dist_to_nearest_mcr_bp)} bp to mcr` : ''
      // The functional annotation goes on its own lines, and only when it adds
      // something the product string did not already say.
      const named = h.eggnog_name && h.eggnog_name !== h.gene_label ? `eggNOG: ${h.eggnog_name}` : ''
      const category = h.cog_description ? `${h.cog_description}${h.cog ? ` (COG ${h.cog})` : ''}` : ''
      const func = h.eggnog_description && h.eggnog_description !== h.gene_label ? h.eggnog_description : ''
      out.push({
        kind, classes: cls, lane: 'gene', s, e, key: h.hit_uid,
        tip: [
          `${h.gene_label ?? 'gene'} (${cls.join(', ')})`,
          `${fmtBp(s)}-${fmtBp(e)} · ${fmtBp(Math.abs(e - s) + 1)} bp`,
          dist, named, category, func,
        ].filter(Boolean),
      })
    }
    ;(mge ?? []).forEach((m, i) => {
      const sp = toSpan(m.start, m.end)
      if (sp) out.push({ kind: 'mge', lane: 'mge', s: sp.s, e: sp.e, key: `mge-${i}`, tip: [`MGE: ${[m.mge_type, m.mge_subtype].filter(Boolean).join(' / ') || m.mge_id || '?'}`, `${fmtBp(sp.s)}-${fmtBp(sp.e)}`] })
    })
    ;(tncomp ?? []).forEach((t, i) => {
      const sp = toSpan(t.start, t.end)
      if (sp) out.push({ kind: 'tn', lane: 'tn', s: sp.s, e: sp.e, key: `tn-${i}`, tip: [`Transposon: ${t.name || t.transposon || '?'}${t.family ? ` (${t.family})` : ''}`, `${fmtBp(sp.s)}-${fmtBp(sp.e)}`] })
    })
    return out.sort((a, b) => a.s - b.s)
  }, [hits, mge, tncomp])

  const trackRef = React.useRef<HTMLDivElement>(null)
  const [view, setView] = React.useState<{ min: number; max: number } | null>(null)
  const [drag, setDrag] = React.useState<{ x0: number; x1: number } | null>(null)
  const [hover, setHover] = React.useState<{ x: number; y: number; lines: string[] } | null>(null)

  if (features.length === 0) return null

  const dataMin = Math.min(...features.map((f) => f.s))
  const dataMax = Math.max(...features.map((f) => f.e))
  // When we know the true contig length, the default window is the WHOLE contig
  // (0..length) so genes sit at real scale; otherwise fall back to the annotated
  // footprint with a little padding. Drag-to-zoom overrides either.
  const hasFullContig = !!contigLength && contigLength > 0
  const pad = Math.max((dataMax - dataMin) * 0.04, 300)
  const fullMin = hasFullContig ? 0 : Math.max(0, dataMin - pad)
  const fullMax = hasFullContig ? (contigLength as number) : dataMax + pad
  const min = view ? view.min : fullMin
  const max = view ? view.max : fullMax
  const span = Math.max(1, max - min)
  const pct = (v: number) => ((v - min) / span) * 100

  const nGenes = features.filter((f) => f.lane === 'gene').length
  const nMobile = features.length - nGenes
  const mcrMids = features.filter((f) => f.lane === 'gene' && f.kind === 'mcr').map((f) => (f.s + f.e) / 2)

  const laneClass = (f: MapFeature) => {
    if (f.lane === 'mge') return `top-1 h-1.5 ${MGE_FILL}`
    if (f.lane === 'tn') return `bottom-1 h-1.5 ${TN_FILL}`
    const mcr = f.kind === 'mcr'
    return `top-1/2 -translate-y-1/2 ${TRACK_FILL[f.kind as GeneClass]} ${mcr ? 'z-10 h-3.5 ring-1 ring-rose-300 dark:ring-rose-600' : 'h-2.5'}`
  }

  function bpAt(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect) return min
    const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return min + frac * span
  }
  function onUp() {
    if (drag) {
      const a = bpAt(Math.min(drag.x0, drag.x1))
      const b = bpAt(Math.max(drag.x0, drag.x1))
      if (b - a > span * 0.02) setView({ min: a, max: b })
      setDrag(null)
    }
  }

  const step = niceStep(span)
  const ticks: number[] = []
  for (let t = Math.ceil(min / step) * step; t <= max; t += step) ticks.push(t)

  const rect = trackRef.current?.getBoundingClientRect()
  const dragLeft = drag && rect ? Math.min(drag.x0, drag.x1) - rect.left : 0
  const dragW = drag && rect ? Math.abs(drag.x1 - drag.x0) : 0

  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
        <span title={hasFullContig ? 'Contig shown to scale. Genes within 25 kb of the mcr are drawn (full CDS context); resistance genes and mobile elements are highlighted.' : 'Annotated footprint (true contig length unknown). Genes within 25 kb of the mcr are drawn.'}>
          Gene map · {nGenes} genes{nMobile ? ` · ${nMobile} mobile` : ''}{hasFullContig ? ` · contig ${fmtBp(contigLength as number)} bp` : ''} · drag to zoom
        </span>
        <span className="flex items-center gap-2">
          <span className="tabular-nums">{fmtBp(Math.round(min))}-{fmtBp(Math.round(max))} bp</span>
          {view && (
            <button type="button" onClick={() => setView(null)} className="rounded border px-1.5 py-0.5 hover:bg-muted">reset</button>
          )}
        </span>
      </div>

      <div
        ref={trackRef}
        onMouseDown={(e) => { setHover(null); setDrag({ x0: e.clientX, x1: e.clientX }) }}
        onMouseMove={(e) => { if (drag) setDrag({ ...drag, x1: e.clientX }) }}
        onMouseUp={onUp}
        onMouseLeave={() => { setDrag(null); setHover(null) }}
        className="relative h-12 w-full cursor-crosshair select-none overflow-hidden rounded-md border bg-muted/30"
      >
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
        {/* genomic islands (IslandPath-DIMOB): drawn under everything else, so
            a band reads as the region a gene sits in rather than a feature. */}
        {(islands ?? []).filter((g) => g.end >= min && g.start <= max).map((g, i) => (
          <div
            key={`isl-${i}`}
            className="absolute inset-y-0 bg-violet-500/15 border-x border-violet-500/40"
            style={{ left: `${pct(g.start)}%`, width: `max(2px, ${pct(g.end) - pct(g.start)}%)` }}
            title={`Genomic island: ${fmtBp(g.start)}-${fmtBp(g.end)} (${fmtBp(g.end - g.start + 1)})`}
          />
        ))}
        {/* gene neighbourhood: shade the flank window around the mcr, the same
            10 kb either side the neighbourhood grouping is built from. */}
        {neighborhood && mcrMids.map((m, i) => (
          <div
            key={`nbh-${i}`}
            className="absolute inset-y-0 border-x-2 border-dashed border-emerald-500/50 bg-emerald-400/15"
            style={{ left: `${pct(m - NEIGHBOURHOOD_FLANK_BP)}%`, width: `${pct(m + NEIGHBOURHOOD_FLANK_BP) - pct(m - NEIGHBOURHOOD_FLANK_BP)}%` }}
            title={`Gene neighbourhood (${kb(NEIGHBOURHOOD_FLANK_BP)} either side of the mcr)`}
          />
        ))}
        {mcrMids.map((m, i) => (
          <div key={`ref-${i}`} className="absolute inset-y-1 w-px bg-rose-500/40" style={{ left: `${pct(m)}%` }} />
        ))}
        {features.filter((f) => f.e >= min && f.s <= max).map((f) => {
          // A gene that is both arg and mrg gets a two-tone bar so neither class
          // is hidden (amber top / sky bottom). Inline background overrides the fill.
          const both = f.lane === 'gene' && !!f.classes && f.classes.includes('arg') && f.classes.includes('mrg')
          return (
            <div
              key={f.key}
              onMouseMove={(e) => { if (!drag) setHover({ x: e.clientX, y: e.clientY, lines: f.tip }) }}
              onMouseLeave={() => setHover(null)}
              className={`absolute rounded-sm ${laneClass(f)} hover:brightness-110`}
              style={{ left: `${pct(f.s)}%`, width: `max(3px, ${pct(f.e) - pct(f.s)}%)`, ...(both ? { background: 'linear-gradient(to bottom, #f59e0b 50%, #0ea5e9 50%)' } : {}) }}
            />
          )
        })}
        {drag && dragW > 1 && (
          <div className="pointer-events-none absolute inset-y-0 border-x border-primary/50 bg-primary/20" style={{ left: dragLeft, width: dragW }} />
        )}
      </div>

      {/* bp ruler */}
      <div className="relative mt-0.5 h-4 w-full text-[10px] text-muted-foreground">
        {ticks.map((t, i) => (
          <div key={i} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${pct(t)}%` }}>
            <div className="mx-auto h-1 w-px bg-border" />
            {fmtBp(Math.round(t))}
          </div>
        ))}
      </div>

      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <LegendDot fill="bg-rose-500" label="mcr" />
        <LegendDot fill="bg-amber-500" label="arg" />
        <LegendDot fill="bg-sky-500" label="mrg" />
        <LegendDot fill="bg-slate-400 dark:bg-slate-500" label="other" />
        {features.some((f) => f.lane === 'mge') && <LegendDot fill={MGE_FILL} label="MGE" />}
        {features.some((f) => f.lane === 'tn') && <LegendDot fill={TN_FILL} label="transposon" />}
        {(islands ?? []).length > 0 && <LegendDot fill="bg-violet-500/40" label="genomic island" />}
      </div>

      {neighborhood && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px]">
          <span className="inline-block size-3 rounded-[2px] border border-dashed border-emerald-500/60 bg-emerald-400/30" />
          <span className="text-muted-foreground">Green band: the mcr gene neighbourhood ({kb(NEIGHBOURHOOD_FLANK_BP)} either side)</span>
          <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
            {neighborhood.groupId != null && (
              <Link href={`/group/${neighborhood.groupId}`} className="font-medium text-primary underline-offset-4 hover:underline">
                See the contigs sharing this neighbourhood
              </Link>
            )}
            {neighborhood.groupId != null && neighborhood.hasClinker && (
              <a
                href={`/api/clinker/${neighborhood.groupId}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary underline-offset-4 hover:underline"
                title="Sequence-level alignment of this group's representative loci (opens in a new tab)"
              >
                clinker alignment 
              </a>
            )}
          </span>
        </div>
      )}

      {hover && (
        <div
          className="pointer-events-none fixed z-50 max-w-xs rounded border bg-card px-2 py-1 text-[11px] shadow-md"
          style={{ left: hover.x + 12, top: hover.y + 14 }}
        >
          {hover.lines.map((l, i) => (
            <div key={i} className={i === 0 ? 'font-medium text-foreground' : 'text-muted-foreground'}>{l}</div>
          ))}
        </div>
      )}
    </div>
  )
}

// --- gene table (clean + sortable, modelled on the proteins table) ---------

type GeneColumn = {
  key: string
  label: string
  align?: 'right'
  title?: string
  sortVal: (h: ContigHit) => number | string | null
  render: (h: ContigHit) => React.ReactNode
}

const GENE_COLUMNS: GeneColumn[] = [
  { key: 'idx', label: 'idx', title: 'Order of located genes along this contig (1 = first). Hover for the raw contig gene number where available.', sortVal: (h: any) => h._ord ?? null, render: (h: any) => <span className="font-mono text-xs" title={h.gene_idx != null ? `contig gene #${h.gene_idx}` : undefined}>{h._ord ?? '-'}</span> },
  { key: 'class', label: 'class', sortVal: classRank, render: (h) => (
    <span className="inline-flex flex-wrap gap-1">
      {geneClasses(h).map((c) => (
        <span key={c} className={`text-xs px-1.5 py-0.5 rounded border ${CLASS_BADGE[c]}`}>{c === 'other' ? '-' : c}</span>
      ))}
    </span>
  ) },
  { key: 'gene_label', label: 'Gene', sortVal: (h) => h.gene_label, render: (h) => <span className="font-medium" title={geneTitle(h)}>{fmt(h.gene_label)}</span> },
  { key: 'amr_class', label: 'AMR class', sortVal: (h) => h.amr_class, render: (h) => <span className="text-xs" title={h.amr_subclass ?? ''}>{h.amr_class ? fmt(h.amr_class) : '-'}</span> },
  { key: 'protein_accession', label: 'Protein', sortVal: (h) => h.protein_accession, render: (h) => h.protein_accession ? <Link className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`/proteins/${encodeURIComponent(h.protein_key || h.protein_accession)}`} title={h.protein_key || undefined}>{h.protein_accession}</Link> : '-' },
  { key: 'tool', label: 'Tool', sortVal: (h) => h.tool, render: (h) => <span className="text-xs text-muted-foreground">{fmt(h.tool)}</span> },
  { key: 'hit_start', label: 'Start', align: 'right', title: 'Absolute start position on the contig (bp).', sortVal: (h) => h.hit_start, render: (h) => fmt(h.hit_start) },
  { key: 'hit_end', label: 'End', align: 'right', title: 'Absolute end position on the contig (bp).', sortVal: (h) => h.hit_end, render: (h) => fmt(h.hit_end) },
  { key: 'length', label: 'Length', align: 'right', title: 'Gene length = |End − Start| + 1 (bp).', sortVal: geneLen, render: (h) => <span className="text-muted-foreground">{fmtLen(h.hit_start, h.hit_end)}</span> },
  { key: 'dist_to_nearest_mcr_idx', label: 'Δ idx to mcr', align: 'right', title: 'Signed gene-index distance to the nearest mcr on this contig (negative = upstream).', sortVal: (h) => h.dist_to_nearest_mcr_idx, render: (h) => <span className={signedClass(h.dist_to_nearest_mcr_idx)}>{fmtSigned(h.dist_to_nearest_mcr_idx)}</span> },
  { key: 'dist_to_nearest_mcr_bp', label: 'Δ bp to mcr', align: 'right', title: 'Signed bp distance between gene midpoints (negative = upstream).', sortVal: (h) => h.dist_to_nearest_mcr_bp, render: (h) => <span className={signedClass(h.dist_to_nearest_mcr_bp)}>{fmtSigned(h.dist_to_nearest_mcr_bp)}</span> },
  { key: 'id', label: 'id %', align: 'right', title: 'AMRFinder identity % or MetGeneDB fident %.', sortVal: (h) => hitIdentity(h), render: (h) => fmtNum(hitIdentity(h), 1) },
  { key: 'qcov', label: 'qcov %', align: 'right', title: 'AMRFinder / MetGeneDB query coverage %.', sortVal: (h) => hitQcov(h), render: (h) => fmtNum(hitQcov(h), 1) },
  { key: 'evalue', label: 'e-value', align: 'right', title: 'MetGeneDB / MetHMM e-value.', sortVal: (h) => hitEvalue(h), render: (h) => fmtExp(hitEvalue(h)) },
  { key: 'bitscore', label: 'bitscore', align: 'right', title: 'MetGeneDB / MetHMM bitscore.', sortVal: (h) => hitBitscore(h), render: (h) => fmtNum(hitBitscore(h), 1) },
]

function GeneTable({ hits }: { hits: ContigHit[] }) {
  const [sortKey, setSortKey] = React.useState('idx')
  const [dir, setDir] = React.useState<'asc' | 'desc'>('asc')

  function toggle(key: string) {
    if (key === sortKey) setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setDir('asc')
    }
  }

  // Assign a consistent 1..N ordinal by genomic position (start, then raw
  // gene_idx). This is always present, unlike the raw contig-wide gene_idx
  // which is null for most hits and otherwise a large arbitrary-looking number.
  const rows = React.useMemo(() => {
    const byPos = [...hits].sort((a, b) => {
      const sa = a.hit_start ?? Number.POSITIVE_INFINITY
      const sb = b.hit_start ?? Number.POSITIVE_INFINITY
      if (sa !== sb) return sa - sb
      return (a.gene_idx ?? 0) - (b.gene_idx ?? 0)
    })
    const ord = new Map<string, number>()
    byPos.forEach((h, i) => ord.set(h.hit_uid, i + 1))
    return hits.map((h) => ({ ...h, _ord: ord.get(h.hit_uid) }))
  }, [hits])

  const sorted = React.useMemo(() => {
    const col = GENE_COLUMNS.find((c) => c.key === sortKey)
    if (!col) return rows
    const m = dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = col.sortVal(a)
      const vb = col.sortVal(b)
      if (va == null && vb == null) return 0
      if (va == null) return 1 // nulls always last
      if (vb == null) return -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * m
      return String(va).localeCompare(String(vb)) * m
    })
  }, [rows, sortKey, dir])

  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {GENE_COLUMNS.map((c) => {
              const active = sortKey === c.key
              return (
                <TableHead key={c.key} className={c.align === 'right' ? 'text-right' : undefined}>
                  <button
                    type="button"
                    title={c.title}
                    onClick={() => toggle(c.key)}
                    className={`inline-flex items-center gap-1 hover:text-foreground ${c.align === 'right' ? 'flex-row-reverse' : ''}`}
                  >
                    {c.label}
                    {active ? (
                      dir === 'asc' ? <ChevronUp className="size-3.5 shrink-0 text-foreground/70" /> : <ChevronDown className="size-3.5 shrink-0 text-foreground/70" />
                    ) : (
                      <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground/40" />
                    )}
                  </button>
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((h) => (
            <TableRow key={h.hit_uid}>
              {GENE_COLUMNS.map((c) => (
                <TableCell key={c.key} className={c.align === 'right' ? 'text-right tabular-nums' : undefined}>
                  {c.render(h)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

// --- small element tables (MGE / transposons) ------------------------------

function ElementTable({ title, head, rows }: { title: string; head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead colSpan={head.length} className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{title}</TableHead>
          </TableRow>
          <TableRow>
            {head.map((h, i) => (
              <TableHead key={i} className={i >= head.length - 2 ? 'text-right' : undefined}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((cells, i) => (
            <TableRow key={i}>
              {cells.map((cell, j) => (
                <TableCell key={j} className={j >= head.length - 2 ? 'text-right tabular-nums' : undefined}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

// --- contig list -----------------------------------------------------------

// Collapsible sub-section inside a contig, mirroring the collapsible panels on
// the proteins page. Uses a native <details> so it needs no extra state.
function Section({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <details className="mb-3 overflow-hidden rounded-md border" open={defaultOpen}>
      <summary className="cursor-pointer bg-muted/30 px-3 py-1.5 text-xs font-medium hover:bg-muted/50">{title}</summary>
      <div className="p-2.5">{children}</div>
    </details>
  )
}

export default function ContigList({
  contigs,
  assemblyKey,
  focusContig,
}: {
  contigs: ContigWithHits[]
  assemblyKey?: string
  /** Contig to open and scroll to, from ?contig= on the assembly page. */
  focusContig?: string | null
}) {
  // A contig named in the URL is the one to open. Arriving without one means the
  // reader came to see the assembly, so nothing is expanded and the contigs sit
  // in their own order: opening the first was a guess that was wrong whenever
  // the mcr contig was the ninetieth, and it hid that fact behind a full detail
  // panel for a contig nobody asked about.
  //
  // Matching ignores the RefSeq prefix and the version, the two ways the same
  // contig is spelled between a protein record and this table.
  const bare = (id: string) => id.replace(/^(NZ_|NC_|NG_)/, '').split('.')[0]
  const wanted = focusContig
    ? contigs.find((c) => bare(c.contig_id) === bare(focusContig))?.contig_id
    : undefined

  const [open, setOpen] = React.useState<string[]>(wanted ? [wanted] : [])
  React.useEffect(() => {
    setOpen(wanted ? [wanted] : [])
    if (wanted) {
      // After the accordion has rendered the opened item, not before.
      const id = window.setTimeout(() => {
        document.getElementById(`contig-${wanted}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 80)
      return () => window.clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assemblyKey, wanted])

  if (contigs.length === 0) {
    return <div className="text-sm text-muted-foreground">No contigs recorded for this assembly.</div>
  }

  return (
    <Accordion type="multiple" value={open} onValueChange={setOpen} className="w-full space-y-2">
      {contigs.map((c) => {
        const nArg = c.hits.filter((h) => h.is_arg).length
        const nMrg = c.hits.filter((h) => h.is_mrg).length
        const nMge = c.mge_elements?.length ?? 0
        const nTn = c.tncomp_elements?.length ?? 0
        const contigHasMcr = !!c.has_mcr || c.hits.some((h) => h.is_mcr === 1)
        // Counted from the genes actually on the contig rather than from
        // contigs.mcr_genes_count, which reads one too high on a third of them:
        // 11,145 contigs carry that column as 2 where the hit table, the CDS
        // table and the drawing all show one gene. Counting the hits keeps the
        // badge and the map saying the same thing.
        const nMcr = c.hits.filter((h) => h.is_mcr === 1).length
        const hasMobility = !!(c.mob_rep_type || c.mob_relaxase_type || c.mob_mpf_type)
        const hasGenomad = !!c.genomad_classification
          || c.genomad_chromosome_score != null
          || c.genomad_plasmid_score != null
          || c.genomad_virus_score != null

        return (
          <AccordionItem key={c.contig_id} value={c.contig_id} id={`contig-${c.contig_id}`} className="overflow-hidden scroll-mt-4 rounded-md border bg-card">
            <AccordionTrigger className="px-3 py-2.5 hover:no-underline">
              <div className="flex flex-1 flex-wrap items-center gap-2 text-left">
                <span className="font-mono text-sm break-all">{c.contig_id}</span>
                {c.contig_class && <Badge>{c.contig_class}</Badge>}
                {c.genomad_classification && <Badge title="geNomad classification">geNomad: {c.genomad_classification}</Badge>}
                {c.mob_relaxase_type && <Badge title="mobility inferred from the MOBsuite relaxase and MPF typing">{mobility(c)}</Badge>}
                {contigHasMcr ? (
                  <span className="text-xs px-2 py-0.5 rounded border bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30">
                    mcr×{nMcr || 1}
                  </span>
                ) : null}
                {nArg > 0 && <span className="text-xs px-2 py-0.5 rounded border bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">arg×{nArg}</span>}
                {nMrg > 0 && <span className="text-xs px-2 py-0.5 rounded border bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30">mrg×{nMrg}</span>}
                {nMge > 0 && <Badge title="MOBsuite MGE elements">MGE×{nMge}</Badge>}
                {nTn > 0 && <Badge title="TnComp transposon hits">Tn×{nTn}</Badge>}
                <span className="ml-auto text-xs text-muted-foreground">{c.hits.length} genes</span>
              </div>
            </AccordionTrigger>

            <AccordionContent className="border-t bg-background/40 px-3 pb-3 pt-3">
              <GeneMap hits={c.hits} mge={c.mge_elements} tncomp={c.tncomp_elements} contigLength={c.length} islands={c.islands} neighborhood={contigHasMcr ? { key: c.nuc_core ?? c.contig_id, groupId: c.neighborhood_group ?? null, hasClinker: !!c.has_clinker } : null} />

              {/* Identity: always visible (not inside a collapsible), selectable text. */}
              <div className="mb-3 space-y-1 text-xs">
                <div>
                  <span className="font-medium text-foreground">accession:</span>{' '}
                  <span className="select-all font-mono">{c.contig_id}</span>
                  <span className="ml-4 font-medium text-foreground">length:</span>{' '}
                  <span className="select-all">{c.length ? `${fmtBp(c.length)} bp` : '-'}</span>
                </div>
                <div className="break-all">
                  <span className="font-medium text-foreground">NCBI nucleotide:</span>{' '}
                  <ExternalLink
                    className="text-primary underline-offset-4 hover:underline"
                    href={`https://www.ncbi.nlm.nih.gov/nuccore/${encodeURIComponent(c.contig_id)}`}
                  >
                    {`https://www.ncbi.nlm.nih.gov/nuccore/${c.contig_id}`}
                  </ExternalLink>
                </div>
              </div>

              {/* geNomad ran on the mcr contigs only, all 34,926 of them, and on none
                  of the 3,307,533 co-occurring ones. On those the section is empty by
                  construction, so it is not drawn rather than offering four dashes. */}
              {hasGenomad && (
                <Section title="geNomad">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground md:grid-cols-4">
                    <div className="md:col-span-4"><span className="font-medium text-foreground">classification:</span> {fmt(c.genomad_classification)}</div>
                    <div><span className="font-medium text-foreground">chromosome:</span> {fmtNum(c.genomad_chromosome_score, 3)}</div>
                    <div><span className="font-medium text-foreground">plasmid:</span> {fmtNum(c.genomad_plasmid_score, 3)}</div>
                    <div><span className="font-medium text-foreground">virus:</span> {fmtNum(c.genomad_virus_score, 3)}</div>
                  </div>
                </Section>
              )}

              {hasMobility && (
                <Section title="MOBsuite">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground md:grid-cols-4">
                    <div className="md:col-span-2">
                      <span className="font-medium text-foreground">mobility:</span> {mobility(c)}
                    </div>
                    <div className="md:col-span-2"><span className="font-medium text-foreground">rep type:</span> {fmt(c.mob_rep_type)}</div>
                    <div><span className="font-medium text-foreground">relaxase:</span> {fmt(c.mob_relaxase_type)}</div>
                    <div><span className="font-medium text-foreground">mpf:</span> {fmt(c.mob_mpf_type)}</div>
                  </div>
                </Section>
              )}

              {(nMge > 0 || nTn > 0) && (
                <Section title={`Mobile elements (${nMge + nTn})`}>
                  {nMge > 0 && (
                    <ElementTable
                      title="MGE elements (MOBsuite)"
                      head={['id', 'type', 'subtype', 'start-end', 'pident']}
                      rows={c.mge_elements.map((m) => [
                        <span className="font-mono text-xs">{fmt(m.mge_id)}</span>,
                        fmt(m.mge_type),
                        fmt(m.mge_subtype),
                        `${fmt(m.start)}-${fmt(m.end)}`,
                        fmt(m.pident),
                      ])}
                    />
                  )}
                  {nTn > 0 && (
                    <div className={nMge > 0 ? 'mt-3' : ''}>
                      <ElementTable
                        title="Transposons (TnComp)"
                        head={['name', 'transposon', 'family / class', 'start-end', 'pident']}
                        rows={c.tncomp_elements.map((t) => [
                          <span className="font-mono text-xs">{fmt(t.name)}</span>,
                          fmt(t.transposon),
                          [t.family, t.class].filter(Boolean).join(' / ') || '-',
                          `${fmt(t.start)}-${fmt(t.end)}`,
                          fmtNum(t.pident, 1),
                        ])}
                      />
                    </div>
                  )}
                </Section>
              )}

              {!contigHasMcr && c.hits.length > 0 && (
                <p className="mb-2 text-xs text-muted-foreground">
                  No <span className="font-mono">mcr</span> gene on this contig, so the “Δ to mcr” columns are empty (no reference point).
                </p>
              )}

              {c.hits.length === 0 ? (
                <div className="text-sm text-muted-foreground">No hits on this contig.</div>
              ) : (
                <GeneTable hits={c.hits} />
              )}
            </AccordionContent>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
