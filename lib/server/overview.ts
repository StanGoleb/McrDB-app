import { getDb, withGenomes } from '@/lib/server/db'

/**
 * Headline counts describing the resource.
 *
 * Read by the landing page and by /api/metadata/overview, so the SQL lives here
 * once: two copies would be free to drift, and the whole point of these numbers
 * is that they agree with what the rest of the site serves.
 *
 * The databases are read-only for the life of the process, so the counts cannot
 * change between requests and are computed once. Several of them scan a
 * three-million-row table, which is cheap once and wasteful on every visit.
 */

export type Overview = {
  proteins: { records: number; uniqueSequences: number; families: number; subfamilies: number }
  origin: { genera: number; species: number; countries: number; yearMin: number; yearMax: number; withYear: number }
  genomes: { assemblies: number; assemblyRows: number; mcrContigs: number; mcrContigRows: number; contigs: number; contigRows: number; neighbourhoodGenes: number; groups: number; islands: number; annotations: number }
}

let cached: Overview | null = null

function compute(): Overview {
  const p = getDb('proteins')
  const g = withGenomes('genomes')
  const one = (db: any, sql: string) => Number((db.prepare(sql).get() as any)?.v ?? 0)

  const years = p.prepare(
    'SELECT MIN(mcrdb_collection_year) AS lo, MAX(mcrdb_collection_year) AS hi FROM proteins WHERE mcrdb_collection_year > 0',
  ).get() as { lo: number; hi: number } | undefined

  return {
    proteins: {
      records: one(p, 'SELECT COUNT(*) AS v FROM proteins'),
      uniqueSequences: one(p, 'SELECT COUNT(DISTINCT src_protein_sequence) AS v FROM proteins'),
      families: one(p, "SELECT COUNT(DISTINCT src_mcr_family) AS v FROM proteins WHERE src_mcr_family != 'missing'"),
      subfamilies: one(p, "SELECT COUNT(DISTINCT src_mcr_subfamily) AS v FROM proteins WHERE src_mcr_subfamily != 'missing'"),
    },
    origin: {
      genera: one(p, 'SELECT COUNT(DISTINCT mcrdb_genus) AS v FROM proteins WHERE mcrdb_genus IS NOT NULL'),
      species: one(p, 'SELECT COUNT(DISTINCT mcrdb_species) AS v FROM proteins WHERE mcrdb_species IS NOT NULL'),
      countries: one(p, "SELECT COUNT(DISTINCT src_country) AS v FROM proteins WHERE src_country IS NOT NULL AND src_country != ''"),
      yearMin: years?.lo ?? 0,
      yearMax: years?.hi ?? 0,
      withYear: one(p, 'SELECT COUNT(*) AS v FROM proteins WHERE mcrdb_collection_year > 0'),
    },
    genomes: {
      // The headline is the annotated contig, which is what the tables hold and
      // what the analysis works on. Where NCBI holds both the GenBank and the
      // RefSeq copy of an assembly, both annotations are loaded and the same
      // sequence appears twice; the distinct-sequence count is reported beside
      // it rather than in place of it, because the two annotations are not
      // interchangeable, their gene calls differ.
      assemblies: one(p, 'SELECT COUNT(DISTINCT src_assembly_accession) AS v FROM proteins WHERE src_assembly_accession IS NOT NULL'),
      assemblyRows: one(g, 'SELECT COUNT(*) AS v FROM assemblies'),
      mcrContigs: one(g, 'SELECT COUNT(*) AS v FROM contigs WHERE has_mcr = 1'),
      mcrContigRows: one(g, 'SELECT COUNT(*) AS v FROM contigs WHERE has_mcr = 1 AND redundant_of IS NULL'),
      contigs: one(g, 'SELECT COUNT(*) AS v FROM contigs'),
      contigRows: one(g, 'SELECT COUNT(*) AS v FROM contigs WHERE redundant_of IS NULL'),
      neighbourhoodGenes: one(g, 'SELECT COUNT(*) AS v FROM contig_cds'),
      groups: one(g, 'SELECT COUNT(DISTINCT group_id) AS v FROM contig_group'),
      islands: one(g, 'SELECT COUNT(*) AS v FROM islands'),
      annotations: one(g, 'SELECT COUNT(*) AS v FROM hits'),
    },
  }
}

export function getOverview(): Overview {
  if (!cached) cached = compute()
  return cached
}
