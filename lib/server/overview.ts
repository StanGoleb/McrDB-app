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
  proteins: { records: number; uniqueSequences: number; families: number; subfamilies: number; commonest: number; singletons: number }
  origin: { genera: number; species: number; countries: number; yearMin: number; yearMax: number; withYear: number }
  genomes: {
    sourceGenomes: number; assemblies: number; assemblyRows: number; mcrContigs: number; contigs: number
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

  // Resistance and metal-resistance calls on the mcr contigs, in one pass.
  //
  // No index helps here: the hit table is 8.3 million rows in a 5 GB file and
  // both columns are mostly NULL, so any form of the test reads the table. What
  // does help is not reading it twice -- as two counts this was 2.5 seconds and
  // the first render of the landing page waited for all of it. The scan is
  // restricted to the mcr contigs because the table covers every contig of
  // every assembly downloaded, 1.27 million of them, and its total says nothing
  // about the neighbourhoods the landing page is describing. Both columns hold
  // a gene name or NULL, never an empty string.
  const calls = g.prepare(
    `SELECT SUM(CASE WHEN amr_gene IS NOT NULL THEN 1 ELSE 0 END) AS arg,
            SUM(CASE WHEN metgene_gene IS NOT NULL THEN 1 ELSE 0 END) AS metal
     FROM hits WHERE contig_class = 'mcr_contig'`,
  ).get() as { arg: number; metal: number }

  const years = p.prepare(
    'SELECT MIN(mcrdb_collection_year) AS lo, MAX(mcrdb_collection_year) AS hi FROM proteins WHERE mcrdb_collection_year > 0',
  ).get() as { lo: number; hi: number } | undefined

  return {
    proteins: {
      records: one(p, 'SELECT COUNT(*) AS v FROM proteins'),
      uniqueSequences: one(p, 'SELECT COUNT(DISTINCT src_protein_sequence) AS v FROM proteins'),
      // The shape of that collapse, which is lopsided: one sequence carries a
      // third of the records while half of them are seen once.
      commonest: one(p, 'SELECT COUNT(*) AS v FROM proteins GROUP BY src_protein_sequence ORDER BY v DESC LIMIT 1'),
      singletons: one(p, 'SELECT COUNT(*) AS v FROM (SELECT 1 FROM proteins GROUP BY src_protein_sequence HAVING COUNT(*) = 1)'),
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
      // How many genomes the records come from. This is the headline figure:
      // one number, counted once per physical genome.
      //
      // NCBI issues the same assembly a GenBank GCA_ and a RefSeq GCF_
      // accession that share their numeric core, so GCA_014851915.1 and
      // GCF_014851915.1 are one genome. Counting accession strings instead
      // counts 99 of these genomes twice, because a genome whose records come
      // partly from each copy is cited under both. Counting the core counts it
      // once, which is what "the records come from N genomes" has to mean.
      //
      // The other two are kept because they answer different questions and both
      // appear on the site: `assemblies` is how many accession strings the
      // records name, `assemblyRows` how many assembly records the pipeline
      // downloaded and parsed. Neither is the number of genomes.
      sourceGenomes: one(p, `SELECT COUNT(DISTINCT SUBSTR(src_assembly_accession, 5,
                               CASE WHEN INSTR(src_assembly_accession, '.') > 0
                                    THEN INSTR(src_assembly_accession, '.') - 5
                                    ELSE LENGTH(src_assembly_accession) - 4 END)) AS v
                             FROM proteins WHERE src_assembly_accession IS NOT NULL`),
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
      //
      argCalls: calls.arg,
      metalCalls: calls.metal,
      annotations: one(g, 'SELECT COUNT(*) AS v FROM hits'),
    },
  }
}

export function getOverview(): Overview {
  if (!cached) cached = compute()
  return cached
}
