import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

// Returns all contigs for an assembly together with the hits (genes) found
// on each contig. Contigs are ordered so the most informative ones come first
// (has_mcr first, then by mcr gene count, then by contig_id). Hits inside a
// contig are ordered by gene_idx (then by hit_start) so adjacent genes stay
// adjacent in the UI.

type ContigRow = {
  contig_id: string
  nuc_core: string | null
  is_no_asm: number | null
  contig_class: string | null
  has_mcr: number | null
  mcr_genes_count: number | null
  genomad_chromosome_score: number | null
  genomad_plasmid_score: number | null
  genomad_virus_score: number | null
  genomad_classification: string | null
  // MOBsuite
  mob_molecule_type: string | null
  mob_primary_cluster: string | null
  mob_secondary_cluster: string | null
  mob_rep_type: string | null
  mob_relaxase_type: string | null
  mob_mpf_type: string | null
  mob_predicted_mobility: string | null
  mob_mash_neighbor: string | null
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
        `SELECT contig_id, nuc_core, is_no_asm, contig_class, has_mcr, mcr_genes_count,
                genomad_chromosome_score, genomad_plasmid_score, genomad_virus_score,
                genomad_classification,
                mob_molecule_type, mob_primary_cluster, mob_secondary_cluster,
                mob_rep_type, mob_relaxase_type, mob_mpf_type,
                mob_predicted_mobility, mob_mash_neighbor,
                mge_elements, tncomp_elements
         FROM contigs
         WHERE assembly_id = ? ${contigsFilter}
         ORDER BY (has_mcr IS NOT NULL AND has_mcr > 0) DESC,
                  COALESCE(mcr_genes_count, 0) DESC,
                  contig_id ASC`,
      )
      .all(...contigsParams) as ContigRow[]

    const totalContigsRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM contigs WHERE assembly_id = ?`)
      .get(assemblyAcc) as { cnt: number } | undefined
    const totalContigs = totalContigsRow ? Number(totalContigsRow.cnt ?? 0) : contigs.length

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

    const out = contigs.map((c) => {
      const { mge_elements, tncomp_elements, ...rest } = c
      return {
        ...rest,
        mge_elements: parseElements(mge_elements),
        tncomp_elements: parseElements(tncomp_elements),
        hits: (hitsByContig.get(c.contig_id) ?? []).map((h) => ({ ...h, tool: deriveTool(h) })),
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
    console.error('genome contigs route error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
