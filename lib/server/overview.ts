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
  genomes: {
    assemblies: number; assemblyRows: number; mcrContigs: number; contigs: number
    neighbourhoodGenes: number; groups: number
    islands: number; islandContigs: number
    argCalls: number; metalCalls: number; annotations: number
  }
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
      // Two different questions, and they have two different answers. This one
      // is how many assemblies the protein records name. assemblyRows is how
      // many assembly records were downloaded and annotated, which is larger
      // because NCBI keeps 5,106 of these genomes under both a GenBank and a
      // RefSeq accession and both copies were loaded. Neither is wrong; they
      // are labelled apart so the page cannot read as if they were the same.
      assemblies: one(p, 'SELECT COUNT(DISTINCT src_assembly_accession) AS v FROM proteins WHERE src_assembly_accession IS NOT NULL'),
      assemblyRows: one(g, 'SELECT COUNT(*) AS v FROM assemblies'),
      mcrContigs: one(g, 'SELECT COUNT(*) AS v FROM contigs WHERE has_mcr = 1'),
      contigs: one(g, 'SELECT COUNT(*) AS v FROM contigs'),
      // The mcr gene sits in contig_cds alongside its neighbours, so counting
      // the table counts the gene the neighbourhood is drawn around as one of
      // its own neighbours. 38,071 of the 794,122 rows are the mcr genes.
      neighbourhoodGenes: one(g, 'SELECT COUNT(*) AS v FROM contig_cds WHERE COALESCE(is_mcr, 0) = 0'),
      groups: one(g, 'SELECT COUNT(DISTINCT group_id) AS v FROM contig_group'),
      islands: one(g, 'SELECT COUNT(*) AS v FROM islands'),
      islandContigs: one(g, 'SELECT COUNT(DISTINCT nuc_core) AS v FROM islands'),
      // Restricted to the mcr contigs. The hit table covers every contig of
      // every assembly downloaded, 1.27 million of them, so its total says
      // nothing about the neighbourhoods this paragraph is describing.
      argCalls: one(g, `SELECT COUNT(*) AS v FROM hits h JOIN contigs c ON c.nuc_core = h.nuc_core
                        WHERE c.has_mcr = 1 AND TRIM(COALESCE(h.amr_gene, '')) <> ''`),
      metalCalls: one(g, `SELECT COUNT(*) AS v FROM hits h JOIN contigs c ON c.nuc_core = h.nuc_core
                          WHERE c.has_mcr = 1 AND TRIM(COALESCE(h.metgene_gene, '')) <> ''`),
      annotations: one(g, 'SELECT COUNT(*) AS v FROM hits'),
    },
  }
}

export function getOverview(): Overview {
  if (!cached) cached = compute()
  return cached
}
