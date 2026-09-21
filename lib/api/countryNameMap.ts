// lib/api/countryNameMap.ts
export const COUNTRY_NAME_MAP: Record<string, string | null> = {
  // synonimy / skróty
  'USA': 'United States of America',
  'Viet Nam': 'Vietnam',
  'Czech Republic': 'Czechia',
  'Korea': 'South Korea',
  'Tanzania': 'United Republic of Tanzania',
  'Serbia': 'Republic of Serbia',

  // terytoria → kraj nadrzędny (albo osobno jeśli masz feature)
  'Hong Kong': 'China',
  'French Guiana': 'France',
  'Guadeloupe': 'France',
  'Martinique': 'France',
  'Svalbard': 'Norway',

  // rzeczy nienadające się na mapę
  'Pacific Ocean': null,
  'Atlantic Ocean': null,
  'Indian Ocean': null,
  'Arctic Ocean': null,
  'not provided': null,
  'missing': null,
}

/** Raw `src_country` spellings drawn under one map name: the name itself plus
 * every synonym or territory folded into it above. Used to turn a click on the
 * map into the equivalent country filter of the protein table. */
export function rawCountriesFor(mapName: string): string[] {
  const raw = [mapName]
  for (const [k, v] of Object.entries(COUNTRY_NAME_MAP)) if (v === mapName && k !== mapName) raw.push(k)
  return raw
}
