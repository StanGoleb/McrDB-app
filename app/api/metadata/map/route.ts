import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb } from '@/lib/server/db'

function parseList(value: string | null) {
  return value ? value.split(',').map((item) => item.trim()).filter(Boolean) : []
}

// NCBI BioSample lat_lon format: "40.7898553 N 73.9531696 W". Returns decimal
// degrees or null when the text does not parse.
const LAT_LON_RE = /^(\d+(?:\.\d+)?)\s*([NS])[,;\s]+(\d+(?:\.\d+)?)\s*([EW])$/i
function parseLatLon(raw: string): { lat: number; lon: number } | null {
  const m = LAT_LON_RE.exec(raw.trim())
  if (!m) return null
  const lat = Number(m[1]) * (m[2].toUpperCase() === 'S' ? -1 : 1)
  const lon = Number(m[3]) * (m[4].toUpperCase() === 'W' ? -1 : 1)
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null
  return { lat, lon }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const scope = url.searchParams.get('scope') === 'family' ? 'family' : 'country'
    const familyParam = url.searchParams.get('family')
    const subfamilyParam = url.searchParams.get('subfamily')

    const db = getDb('proteins')

    if (scope === 'family') {
      const rows = db.prepare(
        `SELECT
           COALESCE(NULLIF(TRIM(src_mcr_family), ''), 'missing') AS family,
           COUNT(*) AS count,
           -- Records with no subfamily are not a subfamily. Mapping the empty
           -- ones to the string 'missing' and counting distinct values added one
           -- to every family that has any: mcr-1 read 38 against 37, mcr-3 42
           -- against 41.
           COUNT(DISTINCT CASE WHEN TRIM(COALESCE(src_mcr_subfamily,'')) NOT IN ('', 'missing')
                               THEN src_mcr_subfamily END) AS subfamilyCount
         FROM proteins
         GROUP BY COALESCE(NULLIF(TRIM(src_mcr_family), ''), 'missing')
         ORDER BY family COLLATE NOCASE`
      ).all() as Array<{ family: string; count: number; subfamilyCount: number }>

      const out: Record<string, { count: number; subfamilyCount: number }> = {}
      for (const row of rows) {
        out[String(row.family)] = {
          count: Number(row.count) || 0,
          subfamilyCount: Number(row.subfamilyCount) || 0,
        }
      }

      return NextResponse.json(out)
    }

    const families = parseList(familyParam)
    const subfamilies = parseList(subfamilyParam)

    const where: string[] = ['src_country IS NOT NULL', "TRIM(src_country) <> ''"]
    const params: unknown[] = []

    if (families.length === 1) {
      where.push('src_mcr_family = ?')
      params.push(families[0])
    } else if (families.length > 1) {
      const placeholders = families.map(() => '?').join(',')
      where.push(`src_mcr_family IN (${placeholders})`)
      params.push(...families)
    }

    if (subfamilies.length === 1) {
      where.push('src_mcr_subfamily = ?')
      params.push(subfamilies[0])
    } else if (subfamilies.length > 1) {
      const placeholders = subfamilies.map(() => '?').join(',')
      where.push(`src_mcr_subfamily IN (${placeholders})`)
      params.push(...subfamilies)
    }

    // Timeline mode: per-country and per-point counts split by collection year,
    // so the client can animate the spread ("what appears when"). Points come
    // from the BioSample lat_lon coordinates where available.
    if (url.searchParams.get('timeline')) {
      // `where` starts with the two src_country conditions; the rest (if any)
      // are the family/subfamily filters, shared with the points query below.
      const famWhere = where.slice(2)
      const famSql = famWhere.length ? ` AND ${famWhere.join(' AND ')}` : ''

      const countryRows = db.prepare(
        `SELECT src_country AS country, mcrdb_collection_year AS year, COUNT(*) AS n
         FROM proteins
         WHERE src_country IS NOT NULL AND TRIM(src_country) <> ''
           AND mcrdb_collection_year IS NOT NULL${famSql}
         GROUP BY src_country, year`
      ).all(...params) as Array<{ country: string; year: number; n: number }>

      const pointRows = db.prepare(
        `SELECT src_lat_lon AS ll, mcrdb_collection_year AS year, COUNT(*) AS n
         FROM proteins
         WHERE src_lat_lon IS NOT NULL AND TRIM(src_lat_lon) <> ''
           AND mcrdb_collection_year IS NOT NULL${famSql}
         GROUP BY src_lat_lon, year`
      ).all(...params) as Array<{ ll: string; year: number; n: number }>

      // Parse + aggregate coordinates (rounded to ~1 km) per year.
      const agg = new Map<string, { lat: number; lon: number; year: number; n: number }>()
      for (const r of pointRows) {
        const p = parseLatLon(String(r.ll))
        if (!p) continue
        const lat = Math.round(p.lat * 100) / 100
        const lon = Math.round(p.lon * 100) / 100
        const key = `${lat}|${lon}|${r.year}`
        const prev = agg.get(key)
        if (prev) prev.n += Number(r.n) || 0
        else agg.set(key, { lat, lon, year: Number(r.year), n: Number(r.n) || 0 })
      }
      const points = Array.from(agg.values()).sort((a, b) => a.year - b.year)

      const years = countryRows.map((r) => Number(r.year)).concat(points.map((p) => p.year))
      const minYear = years.length ? Math.min(...years) : null
      const maxYear = years.length ? Math.max(...years) : null

      return NextResponse.json({
        years: { min: minYear, max: maxYear },
        countries: countryRows.map((r) => ({ country: String(r.country), year: Number(r.year), n: Number(r.n) || 0 })),
        points,
      })
    }

    // Richer per-country breakdown for tooltips: split each country's count by
    // subfamily when a family/subfamily filter is active, else by family.
    if (url.searchParams.get('breakdown')) {
      const col = (families.length || subfamilies.length) ? 'src_mcr_subfamily' : 'src_mcr_family'
      const brows = db.prepare(
        `SELECT src_country AS country,
                COALESCE(NULLIF(TRIM(${col}), ''), 'missing') AS part,
                COUNT(*) AS n
         FROM proteins
         WHERE ${where.join(' AND ')}
         GROUP BY src_country, part`
      ).all(...params) as Array<{ country: string; part: string; n: number }>

      const countries: Record<string, { total: number; parts: Record<string, number> }> = {}
      for (const r of brows) {
        const c = String(r.country)
        if (!countries[c]) countries[c] = { total: 0, parts: {} }
        const n = Number(r.n) || 0
        countries[c].total += n
        countries[c].parts[String(r.part)] = (countries[c].parts[String(r.part)] || 0) + n
      }
      return NextResponse.json({ breakdownBy: col === 'src_mcr_subfamily' ? 'subfamily' : 'family', countries })
    }

    const rows = db.prepare(
      `SELECT src_country AS country, COUNT(*) AS count
       FROM proteins
       WHERE ${where.join(' AND ')}
       GROUP BY src_country
       ORDER BY count DESC, src_country COLLATE NOCASE`
    ).all(...params) as Array<{ country: string; count: number }>

    const out: Record<string, number> = {}
    for (const row of rows) {
      out[String(row.country)] = Number(row.count) || 0
    }

    return NextResponse.json(out)
  } catch (err: any) {
    return serverError('metadata/map', err)
  }
}