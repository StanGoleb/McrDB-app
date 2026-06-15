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
