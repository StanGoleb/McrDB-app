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

    const yr = db.prepare(
      `SELECT MIN(mcrdb_collection_year) AS min, MAX(mcrdb_collection_year) AS max
       FROM proteins WHERE mcrdb_collection_year IS NOT NULL`
    ).get() as { min: number | null; max: number | null }

    return NextResponse.json({
      host_groups: groups,
      environments,
      year_min: yr?.min ?? null,
      year_max: yr?.max ?? null,
    })
  } catch (err: any) {
    console.error('metadata facets error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
