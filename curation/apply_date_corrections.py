"""Apply the curated collection-date corrections to proteins.sqlite.

Only the curated mcrdb_collection_* columns are touched; src_collection_date
keeps the raw NCBI value, so the correction never hides what the source says.
Idempotent - re-running it changes nothing once the rows already match.

Usage:
    python3 curation/apply_date_corrections.py <path-to-proteins.sqlite> [--dry-run]

Re-run this after every pipeline refresh of the database (the pipeline rebuilds
proteins.sqlite from NCBI, which still carries the wrong values upstream).
"""
import csv
import os
import sqlite3
import sys

CORRECTIONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'date_corrections.csv')


def load_corrections(path=CORRECTIONS):
    with open(path, newline='', encoding='utf-8') as fh:
        rows = [r for r in csv.DictReader(l for l in fh if not l.startswith('#'))]
    for r in rows:
        r['corrected_year'] = int(r['corrected_year'])
    return rows


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry_run = '--dry-run' in sys.argv
    if len(args) != 1:
        sys.exit(__doc__)
    db_path = args[0]

    corrections = load_corrections()
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    changed = 0
    try:
        for c in corrections:
            rows = con.execute(
                'SELECT mcrdb_id, src_collection_date, mcrdb_collection_year '
                'FROM proteins WHERE src_assembly_accession = ?',
                (c['assembly_accession'],),
            ).fetchall()
            if not rows:
                print(f"  ! {c['assembly_accession']}: no records (skipped)")
                continue
            for row in rows:
                if row['src_collection_date'] != c['raw_value']:
                    print(f"  ! {row['mcrdb_id']}: raw value is {row['src_collection_date']!r}, "
                          f"expected {c['raw_value']!r} - skipped, re-check the correction")
                    continue
                if row['mcrdb_collection_year'] == c['corrected_year']:
                    continue  # already applied
                print(f"  {row['mcrdb_id']}: {row['mcrdb_collection_year']} -> {c['corrected_year']}")
                if not dry_run:
                    con.execute(
                        'UPDATE proteins SET mcrdb_collection_date_iso = ?, '
                        'mcrdb_collection_year = ?, mcrdb_collection_date_precision = ? '
                        'WHERE mcrdb_id = ?',
                        (c['corrected_iso'], c['corrected_year'], c['corrected_precision'], row['mcrdb_id']),
                    )
                changed += 1
        if dry_run:
            con.rollback()
            print(f"dry run: {changed} record(s) would change")
        else:
            con.commit()
            print(f"applied: {changed} record(s) changed")
    finally:
        con.close()


if __name__ == '__main__':
    main()
