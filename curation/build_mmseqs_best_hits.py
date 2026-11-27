#!/usr/bin/env python3
"""Precompute the two summaries of the mmseqs hits that the table view reads.

The table view asks /api/mmseqs-hits for the identity and coverage of every
protein against a selected mcr family whenever the closest-homolog columns are
shown. Answering that from mmseqs_hits means aggregating up to 3.9 million rows
for a single family; because SQLite runs synchronously on the server's only
thread, that aggregate stalls every other request, for seconds on fast storage
and for most of a minute on slow. Both forms of the question are therefore
answered from tables computed once here.

mmseqs_best_hits holds the best hit per (family, subfamily, target), which is
the answer when no threshold is set.

mmseqs_hit_frontier answers the thresholded form. Filtering hits by identity
and coverage first can change which hit is the best one, so the best hit alone
is not enough; but a hit that another hit of the same group matches or beats on
both identity and coverage can never be the one that decides the answer. The
table keeps the remaining hits, a handful per group, and the aggregate
MAX(pident), MAX(qcov) over those that pass a pair of thresholds equals the same
aggregate over all hits that pass them.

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

    con.execute("DROP TABLE IF EXISTS mmseqs_hit_frontier")
    # Walking a group from the highest identity down, a hit belongs to the
    # frontier when its coverage exceeds every coverage seen above it.
    con.execute("""
        CREATE TABLE mmseqs_hit_frontier AS
        SELECT family, subfamily, target, pident, qcov FROM (
            SELECT family, subfamily, target, pident, qcov,
                   MAX(qcov) OVER (PARTITION BY family, subfamily, target
                                   ORDER BY pident DESC
                                   ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS above
            FROM (SELECT family, subfamily, target, pident, MAX(qcov) AS qcov
                  FROM mmseqs_hits
                  GROUP BY family, subfamily, target, pident))
        WHERE above IS NULL OR qcov > above
    """)
    con.execute("CREATE INDEX idx_frontier_family_sub ON mmseqs_hit_frontier(family, subfamily)")
    con.commit()

    n, f, t = con.execute(
        "SELECT COUNT(*), COUNT(DISTINCT family), COUNT(DISTINCT target) FROM mmseqs_best_hits"
    ).fetchone()
    src = con.execute("SELECT COUNT(*) FROM mmseqs_hits").fetchone()[0]
    frontier = con.execute("SELECT COUNT(*) FROM mmseqs_hit_frontier").fetchone()[0]
    con.close()
    print(f"frontier: {frontier:,} rows")
    print(f"summarised {src:,} hits into {n:,} rows "
          f"({f} families, {t:,} targets) in {time.time() - started:.1f}s")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
