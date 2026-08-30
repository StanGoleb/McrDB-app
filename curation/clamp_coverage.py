#!/usr/bin/env python3
"""Clamp alignment coverage to 100 percent.

MMseqs2 reports coverage as alignment length over query length, and the
alignment length counts gap columns, so a query that aligns end to end with an
insertion comes back at slightly over 100. Eight records carry a coverage
between 100 and 100.75, which is not a value the quantity can take and which a
reader filtering at "at least 100%" sees as noise.

The alignments themselves are untouched; only the reported coverage is capped.
Safe to re-run: a clean database has nothing above 100.

Usage: python3 app/curation/clamp_coverage.py data/proteins.sqlite
"""
import sqlite3
import sys


def main(db_path):
    con = sqlite3.connect(db_path)
    cols = {r[1] for r in con.execute("PRAGMA table_info(proteins)")}
    total = 0
    for col in ("mcrdb_closest_qcov", "mcrdb_qcov"):
        if col not in cols:
            continue
        n = con.execute(f"SELECT COUNT(*) FROM proteins WHERE {col} > 100").fetchone()[0]
        if n:
            con.execute(f"UPDATE proteins SET {col} = 100 WHERE {col} > 100")
            total += n
        print(f"{col}: {n} record(s) above 100 percent")
    con.commit()
    hi = con.execute("SELECT MAX(mcrdb_closest_qcov) FROM proteins").fetchone()[0]
    con.close()
    print(f"clamped {total} value(s); highest coverage is now {hi}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
