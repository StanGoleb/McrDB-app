#!/usr/bin/env python3
"""Per-contig orthologue signatures, at each clustering level.

The neighbourhood grouping compares loci by the sequence clusters of their
flanking genes, precisely because the GenBank product string is free text and
splits identical loci apart: "IS26 family transposase" and "transposase IS26"
are the same gene written twice. The "similar contigs" view was still comparing
loci by that product text, so the application answered the same question two
different ways, one of which its own documentation calls the wrong one.

This writes the signature the grouping uses, for every contig rather than only
the representatives, so the similar view can use it too. One row per contig,
level and cluster; the mcr gene itself is excluded, as it is in the grouping,
because every locus has one and it separates nothing.

Usage: python3 app/curation/build_contig_clusters.py data/genomes.sqlite data/flankseq
"""
import csv
import sqlite3
import sys
from pathlib import Path

LEVELS = ("90", "80", "70", "60", "50")


def cluster_file(flank_dir, level):
    # The 50% clustering is the one stage 23 produces; the rest come from stage 37.
    return flank_dir / ("clust_cluster.tsv" if level == "50" else f"clust_id{level}_cluster.tsv")


def main(db_path, flank_dir):
    flank_dir = Path(flank_dir)
    genes = {}
    with open(flank_dir / "flank_meta.tsv") as fh:
        for r in csv.DictReader(fh, delimiter="\t"):
            if r["is_mcr"] == "1":
                continue
            genes[r["gene"]] = r["nuc_core"]
    print(f"read {len(genes):,} flanking genes")

    con = sqlite3.connect(db_path)
    con.execute("DROP TABLE IF EXISTS contig_clusters")
    con.execute("CREATE TABLE contig_clusters (nuc_core TEXT, level TEXT, cluster TEXT)")

    for level in LEVELS:
        path = cluster_file(flank_dir, level)
        if not path.exists():
            print(f"level {level}: {path.name} not found, skipped")
            continue
        pairs = set()
        with open(path) as fh:
            for rep, member in csv.reader(fh, delimiter="\t"):
                nuc = genes.get(member)
                if nuc:
                    pairs.add((nuc, level, rep))
        con.executemany("INSERT INTO contig_clusters VALUES (?,?,?)", pairs)
        print(f"level {level}: {len(pairs):,} contig-cluster pairs")

    con.execute("CREATE INDEX idx_cc_nuc_level ON contig_clusters(nuc_core, level)")
    con.execute("CREATE INDEX idx_cc_level_cluster ON contig_clusters(level, cluster)")
    con.commit()
    n, c = con.execute("SELECT COUNT(*), COUNT(DISTINCT nuc_core) FROM contig_clusters").fetchone()
    con.close()
    print(f"wrote {n:,} rows over {c:,} contigs")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
