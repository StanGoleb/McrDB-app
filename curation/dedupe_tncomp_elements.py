#!/usr/bin/env python3
"""Remove repeated transposon calls from contigs.tncomp_elements.

Each contig's TnComp result list arrives holding every call exactly three times:
6,375,978 entries across 25,690 contigs reduce to 2,123,715 distinct ones, and
the ratio is 3.00 with no contig below it. Entries are duplicated in full, down
to the coordinates and the identity, so they are the same call repeated rather
than genuinely repeated elements. mge_elements, loaded separately, is unaffected.

Left alone the genome view reports three times as many transposons per contig as
were found, and each contig carries up to 200 kB of redundant JSON into the
browser. Order is preserved and the first occurrence of each call is kept, so
nothing downstream shifts.

Usage: python3 app/curation/dedupe_tncomp_elements.py data/genomes.sqlite
"""
import json
import sqlite3
import sys


def dedupe(blob):
    """Return (new_blob, removed) or None when the row needs no change."""
    try:
        elements = json.loads(blob)
    except (TypeError, ValueError):
        return None
    if not isinstance(elements, list) or len(elements) < 2:
        return None

    seen = set()
    kept = []
    for el in elements:
        key = json.dumps(el, sort_keys=True)
        if key in seen:
            continue
        seen.add(key)
        kept.append(el)
    if len(kept) == len(elements):
        return None
    return json.dumps(kept), len(elements) - len(kept)


def main(db_path):
    con = sqlite3.connect(db_path)
    rows = con.execute(
        "SELECT rowid, tncomp_elements FROM contigs "
        "WHERE tncomp_elements IS NOT NULL AND tncomp_elements != '[]'"
    ).fetchall()

    updates = []
    removed = 0
    for rowid, blob in rows:
        result = dedupe(blob)
        if result is None:
            continue
        new_blob, n = result
        updates.append((new_blob, rowid))
        removed += n

    if not updates:
        print("no duplicated transposon calls found; nothing to do")
        return

    before, = con.execute("SELECT SUM(LENGTH(tncomp_elements)) FROM contigs").fetchone()
    con.executemany("UPDATE contigs SET tncomp_elements = ? WHERE rowid = ?", updates)
    con.commit()
    after, = con.execute("SELECT SUM(LENGTH(tncomp_elements)) FROM contigs").fetchone()
    con.close()

    print(f"removed {removed:,} duplicated calls from {len(updates):,} contigs")
    print(f"tncomp_elements: {before / 1e6:.0f} MB -> {after / 1e6:.0f} MB")
    print("run VACUUM on the database to return the freed pages to the filesystem")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
