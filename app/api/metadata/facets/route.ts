import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

// Distinct values + count for the faceted filters, plus the collection-year range.
export async function GET() {
  try {
    const db = getDb('proteins')

    const groups = db.prepare(
      `SELECT mcrdb_host_group AS value, COUNT(*) AS count
       FROM proteins WHERE mcrdb_host_group IS NOT NULL AND TRIM(mcrdb_host_group) <> ''
       GROUP BY mcrdb_host_group ORDER BY count DESC`
    ).all()

    const environments = db.prepare(
      `SELECT mcrdb_environment AS value, COUNT(*) AS count
       FROM proteins WHERE mcrdb_environment IS NOT NULL AND TRIM(mcrdb_environment) <> ''
       GROUP BY mcrdb_environment ORDER BY count DESC`
    ).all()

    // The bacterium itself. src_organism carries the strain designation, so it
    // is split into genus and binomial at build time; those are what the filters
    // use, and the raw string stays available as a column.
    const genera = db.prepare(
      `SELECT mcrdb_genus AS value, COUNT(*) AS count
       FROM proteins WHERE mcrdb_genus IS NOT NULL AND TRIM(mcrdb_genus) <> ''
       GROUP BY mcrdb_genus ORDER BY count DESC`
    ).all()

    const species = db.prepare(
      `SELECT mcrdb_species AS value, COUNT(*) AS count
       FROM proteins WHERE mcrdb_species IS NOT NULL AND TRIM(mcrdb_species) <> ''
       GROUP BY mcrdb_species ORDER BY count DESC`
    ).all()

    const countries = db.prepare(
      `SELECT src_country AS value, COUNT(*) AS count
       FROM proteins WHERE src_country IS NOT NULL AND TRIM(src_country) <> ''
       GROUP BY src_country ORDER BY count DESC`
    ).all()

    // Location and replicon are properties of the contig, not of the protein
    // record, so they come from the genome database through the accession link.
    const genomes = getDb('genomes')
    const locations = genomes.prepare(
      `SELECT genomad_classification AS value, COUNT(*) AS count
       FROM contigs WHERE has_mcr = 1 AND genomad_classification IN ('plasmid','chromosome','virus')
       GROUP BY genomad_classification ORDER BY count DESC`
    ).all()

    const repliconRows = genomes.prepare(
      `SELECT mob_rep_type AS raw, COUNT(*) AS count FROM contigs
       WHERE has_mcr = 1 AND mob_rep_type IS NOT NULL AND TRIM(mob_rep_type) <> ''
       GROUP BY mob_rep_type`
    ).all() as Array<{ raw: string; count: number }>
    // A contig can be typed with several replicons at once, and MOB-suite's own
    // internal cluster ids are not replicon names, so split and drop those.
    const repliconCounts = new Map<string, number>()
    for (const r of repliconRows) {
      for (const part of String(r.raw).split(',')) {
        const name = part.trim()
        if (!name || name.toLowerCase().startsWith('rep_cluster')) continue
        repliconCounts.set(name, (repliconCounts.get(name) ?? 0) + r.count)
      }
    }
    const replicons = [...repliconCounts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count)

    const yr = db.prepare(
      `SELECT MIN(mcrdb_collection_year) AS min, MAX(mcrdb_collection_year) AS max
       FROM proteins WHERE mcrdb_collection_year IS NOT NULL`
    ).get() as { min: number | null; max: number | null }

    return NextResponse.json({
      host_groups: groups,
      environments,
      genera,
      species,
      countries,
      locations,
      replicons,
      year_min: yr?.min ?? null,
      year_max: yr?.max ?? null,
    })
  } catch (err: any) {
    console.error('metadata facets error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
