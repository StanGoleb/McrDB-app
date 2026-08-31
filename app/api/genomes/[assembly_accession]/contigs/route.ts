import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import fs from 'node:fs'
import path from 'node:path'
import { getDb, withEggnog } from '@/lib/server/db'

// Group ids that have a precomputed clinker comparison figure (read once).
const CLINKER_DIR = path.join(process.env.MCRDB_DATA_DIR || '/data', 'clinker_groups')
let clinkerGroups: Set<string> | null = null
function hasClinker(groupId: number | null): boolean {
  if (groupId == null) return false
  if (clinkerGroups == null) {
    try { clinkerGroups = new Set(fs.readdirSync(CLINKER_DIR).filter((f) => f.endsWith('.html')).map((f) => f.slice(1, -5))) }
    catch { clinkerGroups = new Set() }
  }
  return clinkerGroups.has(String(groupId))
}

// Returns all contigs for an assembly together with the hits (genes) found
// on each contig. Contigs are ordered so the most informative ones come first
// (has_mcr first, then by mcr gene count, then by contig_id). Hits inside a
// contig are ordered by gene_idx (then by hit_start) so adjacent genes stay
// adjacent in the UI.

type ContigRow = {
  contig_id: string
  nuc_core: string | null
  length: number | null
  is_no_asm: number | null
  contig_class: string | null
  has_mcr: number | null
  mcr_genes_count: number | null
  genomad_chromosome_score: number | null
  genomad_plasmid_score: number | null
  genomad_virus_score: number | null
  genomad_classification: string | null
  // MOBsuite. Only the three typing columns below are populated in this build:
  // molecule_type came back as "chromosome" for every contig (including the
  // 28 594 that geNomad classifies as plasmid), and predicted_mobility,
  // primary/secondary cluster and mash_neighbor are empty throughout, so they
  // are not selected - showing them stated something false next to the geNomad
  // panel. Mobility is derived below from relaxase/MPF the way MOB-suite does.
  mob_rep_type: string | null
  mob_relaxase_type: string | null
  mob_mpf_type: string | null
  // JSON-encoded element lists (parsed before sending to the client)
  mge_elements: string | null
  tncomp_elements: string | null
}

// A hit/gene on a contig. Mirrors the genomes_v4 `hits` schema: the previously
// pre-merged columns (tool_winner / gene_name / product_name / identity_pct /
// qcov_pct / evalue / bitscore) were replaced by a unified `gene_label` plus
// separate per-tool columns (amr_* / metgene_* / methmm_*). `tool` is derived
// server-side from which annotation is present (same priority as gene_label).
type HitRow = {
  hit_uid: string
  contig_id: string
  protein_accession: string | null
  protein_key: string | null
  gene_label: string | null
  hit_start: number | null
  hit_end: number | null
  gene_idx: number | null
  is_mcr: number | null
  is_arg: number | null
  is_mrg: number | null
  dist_to_nearest_mcr_idx: number | null
  dist_to_nearest_mcr_bp: number | null
  n_other_arg_contig: number | null
  n_other_arg_assembly: number | null
  n_other_mrg_contig: number | null
  n_other_mrg_assembly: number | null
  n_other_mcr_contig: number | null
  n_other_mcr_assembly: number | null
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

function deriveTool(h: HitRow): string | null {
  if (h.is_mcr) return 'mcr'
  if (h.amr_gene) return 'amrfinder'
  if (h.metgene_gene) return 'metgenedb'
  if (h.methmm_gene) return 'methmm'
  return null
}

function parseElements(raw: string | null): any[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export async function GET(_request: Request, context: any) {
  try {
    const params = await context?.params
    const raw = params?.assembly_accession
    const assemblyAcc = Array.isArray(raw) ? String(raw[0] ?? '').trim() : String(raw ?? '').trim()
    if (!assemblyAcc) {
      return NextResponse.json({ error: 'assembly_accession is required' }, { status: 400 })
    }

    const url = new URL(_request.url)
    const includeEmpty = url.searchParams.get('include_empty') === 'true'

    const db = getDb('genomes')

    const contigsFilter = includeEmpty
      ? ''
      : `AND contig_id IN (SELECT DISTINCT contig_id FROM hits WHERE assembly_id = ?)`

    const contigsParams: any[] = includeEmpty ? [assemblyAcc] : [assemblyAcc, assemblyAcc]

    const contigs = db
      .prepare(
        `SELECT contig_id, nuc_core, length, is_no_asm, contig_class, has_mcr, mcr_genes_count,
                genomad_chromosome_score, genomad_plasmid_score, genomad_virus_score,
                genomad_classification,
                mob_rep_type, mob_relaxase_type, mob_mpf_type,
                mge_elements, tncomp_elements
         FROM contigs
         WHERE assembly_id = ? ${contigsFilter}
         ORDER BY (has_mcr IS NOT NULL AND has_mcr > 0) DESC,
                  COALESCE(mcr_genes_count, 0) DESC,
                  contig_id ASC`,
         // mcr_genes_count only orders the list here. It reads one too high on
         // a third of the contigs, which shifts a few rows and nothing else; the
         // number shown to the reader is counted from the genes themselves.
      )
      .all(...contigsParams) as ContigRow[]

    const totalContigsRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM contigs WHERE assembly_id = ?`)
      .get(assemblyAcc) as { cnt: number } | undefined
    const totalContigs = totalContigsRow ? Number(totalContigsRow.cnt ?? 0) : contigs.length

    // No contigs at all under this accession means the assembly is not in the
    // database, which is a missing resource. An assembly that exists but has no
    // contig matching the filter is an empty result, and stays a 200.
    if (totalContigs === 0) {
      return NextResponse.json({ error: 'assembly not found' }, { status: 404 })
    }

    if (contigs.length === 0) {
      return NextResponse.json({
        assembly_accession: assemblyAcc,
        n_contigs: 0,
        n_contigs_total: totalContigs,
        n_hits: 0,
        include_empty: includeEmpty,
        contigs: [],
      })
    }

    const hits = db
      .prepare(
        `SELECT hit_uid, contig_id, protein_accession, protein_key, gene_label,
                hit_start, hit_end, gene_idx,
                is_mcr, is_arg, is_mrg,
                dist_to_nearest_mcr_idx, dist_to_nearest_mcr_bp,
                n_other_arg_contig, n_other_arg_assembly,
                n_other_mrg_contig, n_other_mrg_assembly,
                n_other_mcr_contig, n_other_mcr_assembly,
                mcr_family, mcr_subfamily, closest_family, closest_subfamily,
                amr_gene, amr_pident, amr_qcov, amr_type, amr_class, amr_subclass,
                metgene_gene, metgene_fident, metgene_qcov, metgene_evalue, metgene_bitscore,
                methmm_gene, methmm_evalue, methmm_bitscore,
                genomad_classification
         FROM hits
         WHERE assembly_id = ?
         ORDER BY contig_id ASC,
                  CASE WHEN gene_idx IS NULL THEN 1 ELSE 0 END,
                  gene_idx ASC,
                  hit_start ASC`,
      )
      .all(assemblyAcc) as HitRow[]

    const hitsByContig = new Map<string, HitRow[]>()
    for (const h of hits) {
      const list = hitsByContig.get(h.contig_id)
      if (list) list.push(h)
      else hitsByContig.set(h.contig_id, [h])
    }

    // Re-derive signed distance to the nearest mcr gene per contig.
    for (const [, list] of hitsByContig) {
      const mcrs = list.filter((h) => h.is_mcr === 1 && h.gene_idx != null) as Array<HitRow & { gene_idx: number }>
      if (mcrs.length === 0) continue
      for (const h of list) {
        if (h.is_mcr === 1) {
          h.dist_to_nearest_mcr_idx = 0
          h.dist_to_nearest_mcr_bp = 0
          continue
        }
        if (h.gene_idx == null) continue

        let nearest = mcrs[0]
        let bestAbs = Math.abs(h.gene_idx - nearest.gene_idx)
        for (let i = 1; i < mcrs.length; i++) {
          const d = Math.abs(h.gene_idx - mcrs[i].gene_idx)
          if (d < bestAbs) {
            bestAbs = d
            nearest = mcrs[i]
          }
        }

        h.dist_to_nearest_mcr_idx = h.gene_idx - nearest.gene_idx

        if (h.hit_start != null && h.hit_end != null && nearest.hit_start != null && nearest.hit_end != null) {
          const mid = (h.hit_start + h.hit_end) / 2
          const mcrMid = (nearest.hit_start + nearest.hit_end) / 2
          h.dist_to_nearest_mcr_bp = Math.round(mid - mcrMid)
        }
      }
    }

    // Backbone CDS around the mcr (all genes, not just resistance hits), so the
    // gene map shows the real neighbourhood. Grouped per contig by nuc_core.
    // The GenBank product string says what the depositor called the gene; the
    // eggNOG columns say what family it belongs to and what that family does,
    // which is what makes an unnamed neighbour readable. Joined on the protein
    // accession together with the contig, because one accession is shared by
    // every contig carrying an identical protein.
    const withFunction = withEggnog('genomes')
    const cdsSql = withFunction
      ? `SELECT c.nuc_core, c.start, c.end, c.strand, c.product, c.protein_id, c.is_mcr,
                e.eggnog_cog_category AS cog, e.eggnog_cog_description AS cog_description,
                e.eggnog_preferred_name AS gene_name, e.eggnog_description AS function_description
         FROM contig_cds c
         LEFT JOIN egg.eggnog e
           ON e.protein_accession = c.protein_id AND e.nuc_core = c.nuc_core
         WHERE c.assembly = ?`
      : 'SELECT nuc_core, start, end, strand, product, protein_id, is_mcr FROM contig_cds WHERE assembly = ?'
    const cdsRows = db.prepare(cdsSql).all(assemblyAcc) as Array<{
      nuc_core: string; start: number; end: number; strand: number; product: string; protein_id: string; is_mcr: number
      cog?: string | null; cog_description?: string | null; gene_name?: string | null; function_description?: string | null
    }>
    const cdsByNuc = new Map<string, typeof cdsRows>()
    for (const r of cdsRows) {
      const list = cdsByNuc.get(r.nuc_core)
      if (list) list.push(r)
      else cdsByNuc.set(r.nuc_core, [r])
    }

    // Neighbourhood similarity group per contig (for the clinker comparison link).
    const groupRows = db.prepare('SELECT contig, group_id FROM contig_group WHERE assembly = ?').all(assemblyAcc) as Array<{ contig: string; group_id: number }>
    const groupByNuc = new Map(groupRows.map((r) => [r.contig, r.group_id]))

    // Genomic islands (IslandPath-DIMOB, pipeline stage 26). Only chromosomal
    // contigs were scanned, so most contigs simply have none.
    const islandsByNuc = new Map<string, Array<{ start: number; end: number }>>()
    const nucs = contigs.map((c) => c.nuc_core).filter(Boolean) as string[]
    if (nucs.length > 0) {
      const ph = nucs.map(() => '?').join(',')
      const islandRows = db
        .prepare(`SELECT nuc_core, island_start, island_end FROM islands WHERE nuc_core IN (${ph}) ORDER BY island_start`)
        .all(...nucs) as Array<{ nuc_core: string; island_start: number; island_end: number }>
      for (const r of islandRows) {
        const list = islandsByNuc.get(r.nuc_core)
        const span = { start: r.island_start, end: r.island_end }
        if (list) list.push(span)
        else islandsByNuc.set(r.nuc_core, [span])
      }
    }

    const out = contigs.map((c) => {
      const { mge_elements, tncomp_elements, ...rest } = c
      const groupId = groupByNuc.get(c.nuc_core as string) ?? null
      const baseHits = (hitsByContig.get(c.contig_id) ?? []).map((h) => ({ ...h, tool: deriveTool(h) }))
      // Add backbone CDS whose midpoint is not already inside a resistance hit
      // (those are drawn from hits with their proper class); the rest are "other".
      const ranges = baseHits
        .filter((h) => h.hit_start != null && h.hit_end != null)
        .map((h) => [Math.min(h.hit_start as number, h.hit_end as number), Math.max(h.hit_start as number, h.hit_end as number)] as [number, number])
      const cds = (cdsByNuc.get(c.nuc_core as string) ?? [])
        .filter((g) => { const mid = (g.start + g.end) / 2; return !ranges.some(([lo, hi]) => mid >= lo && mid <= hi) })
        .map((g) => ({
          hit_uid: `cds-${g.protein_id}-${g.start}`,
          contig_id: c.contig_id,
          protein_accession: g.protein_id,
          protein_key: null,
          gene_label: g.product,
          tool: 'cds',
          hit_start: g.start, hit_end: g.end, gene_idx: null,
          strand: g.strand,
          is_mcr: g.is_mcr ? 1 : 0, is_arg: 0, is_mrg: 0,
          dist_to_nearest_mcr_idx: null, dist_to_nearest_mcr_bp: null,
          mcr_family: null, mcr_subfamily: null, closest_family: null, closest_subfamily: null,
          amr_gene: null, amr_pident: null, amr_qcov: null, amr_type: null, amr_class: null, amr_subclass: null,
          metgene_gene: null, metgene_fident: null, metgene_qcov: null, metgene_evalue: null, metgene_bitscore: null,
          methmm_gene: null, methmm_evalue: null, methmm_bitscore: null,
          genomad_classification: null,
          cog: g.cog ?? null,
          cog_description: g.cog_description ?? null,
          eggnog_name: g.gene_name || null,
          eggnog_description: g.function_description || null,
        })) as any[]
      return {
        ...rest,
        neighborhood_group: groupId,
        islands: islandsByNuc.get(c.nuc_core as string) ?? [],
        has_clinker: hasClinker(groupId),
        mge_elements: parseElements(mge_elements),
        tncomp_elements: parseElements(tncomp_elements),
        hits: [...baseHits, ...cds],
      }
    })

    return NextResponse.json({
      assembly_accession: assemblyAcc,
      n_contigs: contigs.length,
      n_contigs_total: totalContigs,
      n_hits: hits.length,
      include_empty: includeEmpty,
      contigs: out,
    })
  } catch (err: any) {
    return serverError('genomes/[assembly_accession]/contigs', err)
  }
}
