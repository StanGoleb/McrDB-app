#!/usr/bin/env python3
"""Load the IslandPath-DIMOB calls into the application database.

Reads the islands table produced by pipeline stage 27 and replaces the `islands`
table in genomes.sqlite, which is what the contig gene map draws the violet
island bands from.

Usage: python3 app/curation/load_islands.py data/islands_v2.tsv data/genomes.sqlite
"""
import csv
import sqlite3
import sys


def main(tsv_path, db_path):
    rows = []
    with open(tsv_path) as fh:
        for r in csv.DictReader(fh, delimiter="\t"):
            start, end = int(r["island_start"]), int(r["island_end"])
            rows.append((r["nuc_core"], start, end, end - start + 1))
    if not rows:
        sys.exit("no island rows read - refusing to replace the table")

    con = sqlite3.connect(db_path)
    con.execute("DROP TABLE IF EXISTS islands")
    con.execute("CREATE TABLE islands (nuc_core TEXT, island_start INTEGER, "
                "island_end INTEGER, island_length INTEGER)")
    con.executemany("INSERT INTO islands VALUES (?,?,?,?)", rows)
    con.execute("CREATE INDEX IF NOT EXISTS idx_islands_nuc ON islands(nuc_core)")
    con.commit()
    n, c = con.execute("SELECT COUNT(*), COUNT(DISTINCT nuc_core) FROM islands").fetchone()
    con.close()
    print(f"loaded {n:,} islands over {c:,} contigs into {db_path}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
