#!/usr/bin/env python3
"""Precompute the best mmseqs hit per (family, subfamily, target).

The table view asks /api/mmseqs-hits for the identity and coverage of every
protein against a selected mcr family whenever the closest-homolog columns are
shown. Answering that from mmseqs_hits means aggregating up to 3.9 million rows
for a single family, which takes over a second; because SQLite runs
synchronously on the server's only thread, that second stalls every other
request. The aggregate is the same on every call, so it is computed once here.

The thresholded case is not covered: filtering hits by identity and coverage
first can change which hit is the best one, so a request that sets pident_min or
qcov_min still runs the live aggregate.

Usage: python3 app/curation/build_mmseqs_best_hits.py data/mmseqs_index.sqlite
"""
import sqlite3
import sys
import time


def main(db_path):
    con = sqlite3.connect(db_path)
    started = time.time()

    con.execute("DROP TABLE IF EXISTS mmseqs_best_hits")
    con.execute("""
        CREATE TABLE mmseqs_best_hits AS
        SELECT family, subfamily, target,
               MAX(pident) AS pident,
               MAX(qcov)   AS qcov
        FROM mmseqs_hits
        GROUP BY family, subfamily, target
    """)
    # Served both with and without a subfamily, so index each entry point.
    con.execute("CREATE INDEX idx_best_family ON mmseqs_best_hits(family, pident DESC)")
    con.execute("CREATE INDEX idx_best_family_sub ON mmseqs_best_hits(family, subfamily, pident DESC)")
    con.commit()

    n, f, t = con.execute(
        "SELECT COUNT(*), COUNT(DISTINCT family), COUNT(DISTINCT target) FROM mmseqs_best_hits"
    ).fetchone()
    src = con.execute("SELECT COUNT(*) FROM mmseqs_hits").fetchone()[0]
    con.close()
    print(f"summarised {src:,} hits into {n:,} rows "
          f"({f} families, {t:,} targets) in {time.time() - started:.1f}s")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
