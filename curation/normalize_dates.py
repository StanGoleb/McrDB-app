"""Normalize NCBI collection_date strings to ISO-8601.

Returns (date_iso, year, precision) where:
  date_iso  : 'YYYY', 'YYYY-MM' or 'YYYY-MM-DD' (or None if undatable)
  year      : int or None
  precision : 'day' | 'month' | 'year' | 'range' | None
Raw value is always kept separately in the pipeline.
"""
import re
from datetime import date

_MON = {m: i for i, m in enumerate(
    ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'], start=1)}

def _y(s):
    return 1900 <= int(s) <= 2035   # plausible collection year guard (pre-2010 = review)

# Excel writes dates as a day count from 1899-12-30 (the offset absorbs its
# 1900-leap-year bug for every serial > 60). A bare year typed into a
# date-formatted cell is therefore rendered as a date in 1905: serial 2015 ->
# 1905-07-07. Every plausible year (1900-2035) lands between 1905-03 and 1905-07,
# so a collection date in that window is not a real date - it is the year itself.
_EXCEL_EPOCH = date(1899, 12, 30)

def excel_serial_year(iso_day):
    """If 'YYYY-MM-DD' is an Excel serial-date artefact, return the year the
    submitter actually typed; otherwise None."""
    m = re.fullmatch(r'(\d{4})-(\d{2})-(\d{2})', iso_day or '')
    if not m:
        return None
    y, mo, d = int(m[1]), int(m[2]), int(m[3])
    if y != 1905:
        return None
    serial = (date(y, mo, d) - _EXCEL_EPOCH).days
    return serial if 1900 <= serial <= 2035 else None

def normalize_collection_date(raw):
    if raw is None:
        return (None, None, None)
    s = str(raw).strip()
    if not s:
        return (None, None, None)

    # ISO datetime "YYYY-MM-DDThh:mm:ssZ" -> keep the date part only
    m = re.match(r'(\d{4}-\d{2}-\d{2})[T ]\d', s)
    if m:
        s = m[1]

    # range "A/B" (BioSample) -> resolve only if both ends share a year
    if '/' in s:
        parts = [p.strip() for p in s.split('/')]
        years = []
        for p in parts:
            d, y, _ = normalize_collection_date(p)
            years.append(y)
        if len(years) == 2 and years[0] and years[1] and years[0] == years[1]:
            return (str(years[0]), years[0], 'range')
        return (None, None, 'range')   # ambiguous span -> keep raw only

    # YYYY-MM-DD
    m = re.fullmatch(r'(\d{4})-(\d{2})-(\d{2})', s)
    if m and _y(m[1]):
        # A 1905 date that is really a spreadsheet serial: recover the year.
        serial_year = excel_serial_year(s)
        if serial_year is not None:
            return (str(serial_year), serial_year, 'year')
        return (s, int(m[1]), 'day')
    # YYYY-MM
    m = re.fullmatch(r'(\d{4})-(\d{2})', s)
    if m and _y(m[1]):
        return (s, int(m[1]), 'month')
    # YYYY
    m = re.fullmatch(r'(\d{4})', s)
    if m and _y(m[1]):
        return (s, int(m[1]), 'year')
    # DD-Mon-YYYY
    m = re.fullmatch(r'(\d{1,2})-([A-Za-z]{3})-(\d{4})', s)
    if m and m[2].lower() in _MON and _y(m[3]):
        return (f"{m[3]}-{_MON[m[2].lower()]:02d}-{int(m[1]):02d}", int(m[3]), 'day')
    # Mon-YYYY
    m = re.fullmatch(r'([A-Za-z]{3})-(\d{4})', s)
    if m and m[1].lower() in _MON and _y(m[2]):
        return (f"{m[2]}-{_MON[m[1].lower()]:02d}", int(m[2]), 'month')
    # YYYY-Mon  /  YYYY-Mon-DD  (rare)
    m = re.fullmatch(r'(\d{4})-([A-Za-z]{3})(?:-(\d{1,2}))?', s)
    if m and m[2].lower() in _MON and _y(m[1]):
        if m[3]:
            return (f"{m[1]}-{_MON[m[2].lower()]:02d}-{int(m[3]):02d}", int(m[1]), 'day')
        return (f"{m[1]}-{_MON[m[2].lower()]:02d}", int(m[1]), 'month')

    return (None, None, None)  # unparseable -> keep raw, flag


if __name__ == '__main__':
    import sys, collections
    prec = collections.Counter(); unparsed = []
    total = parsed = 0
    for line in sys.stdin:
        raw = line.rstrip('\n').split('\t')[0]
        if not raw.strip():
            continue
        total += 1
        iso, year, p = normalize_collection_date(raw)
        prec[p] += 1
        if p is None:
            unparsed.append(raw)
        else:
            parsed += 1
    print(f"distinct values tested : {total}")
    print(f"resolved to ISO/year   : {parsed}  ({100*parsed/total:.1f}%)")
    print("by precision:", dict(prec))
    print("unparseable (kept raw):", len(unparsed))
    for u in unparsed[:30]:
        print("   ?", u)
