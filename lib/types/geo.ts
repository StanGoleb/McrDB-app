// lib/types/geo.ts

export interface GeoLoc {
  accession: string
  country: string | null
  geo_loc_name?: string | null
  host?: string | null
  isolation_source?: string | null

  // pola potrzebne do filtrowania po family/subfamily
  mcr_family?: string | null
  mcr_subfamily?: string | null
}

export interface GetGeoLocParams {
  country?: string | null
  family?: string | null      // <-- dodane
  subfamily?: string | null   // <-- dodane
}
