#!/usr/bin/env python3
"""Load the neighbourhood grouping into the application database.

Stages 23 and 23b produce three tables: which group each contig belongs to,
which variant of that group it is, and the genes of each representative locus.
The application reads all three - the group index, the variant comparison and
the link from a contig to its own group.

Gene rows are rebuilt from the full CDS table, positioned relative to the mcr
gene so variants of one group line up when drawn.

Usage: python3 app/curation/load_neighbourhood_groups.py data/genomes.sqlite \
           data/cds_full/cds_full.sqlite data/neighborhoods [flank_bp]
"""
import csv
import sqlite3
import sys
from collections import defaultdict
from pathlib import Path

FLANK = 10000


def main(db_path, cds_path, nbh_dir, flank=FLANK):
    nbh = Path(nbh_dir)
    con = sqlite3.connect(db_path)
    con.execute("ATTACH DATABASE ? AS cf", (cds_path,))

    gmap = list(csv.DictReader(open(nbh / "neighborhood_group_map.tsv"), delimiter="\t"))
    vmap = list(csv.DictReader(open(nbh / "neighborhood_variant_map.tsv"), delimiter="\t"))
    reps = list(csv.DictReader(open(nbh / "neighborhood_group_reps.tsv"), delimiter="\t"))
    print(f"read {len(gmap):,} group rows, {len(vmap):,} variant rows, {len(reps):,} representatives")

    con.execute("DROP TABLE IF EXISTS contig_group")
    con.execute("CREATE TABLE contig_group (contig TEXT, assembly TEXT, group_id INTEGER)")
    con.executemany("INSERT INTO contig_group VALUES (?,?,?)",
                    [(r["contig"], r["assembly"], int(r["group_id"])) for r in gmap])

    con.execute("DROP TABLE IF EXISTS contig_variant")
    con.execute("CREATE TABLE contig_variant (contig TEXT, assembly TEXT, group_id INTEGER,"
                " variant_idx INTEGER)")
    con.executemany("INSERT INTO contig_variant VALUES (?,?,?,?)",
                    [(r["contig"], r["assembly"], int(r["group_id"]), int(r["variant_idx"]))
                     for r in vmap])

    # genes of each representative, placed relative to its mcr gene
    anchors = defaultdict(list)
    for nuc, s, e in con.execute(
            "SELECT nuc_core, hit_start, hit_end FROM hits "
            "WHERE is_mcr=1 AND hit_start IS NOT NULL"):
        anchors[nuc].append((s, e))

    want = {}
    for r in reps:
        want[r["contig"]] = (int(r["group_id"]), int(r["variant_idx"]),
                             int(r["variant_size"]), r["assembly"])

    rows = []
    for nuc, start, end, strand, product in con.execute(
            "SELECT nuc_core, start, end, strand, product FROM cf.cds"):
        meta = want.get(nuc)
        if meta is None:
            continue
        a = anchors.get(nuc)
        if not a:
            continue
        lo, hi = a[0]
        centre = (lo + hi) // 2
        if end < centre - flank or start > centre + flank:
            continue
        gid, vidx, vsize, asm = meta
        is_mcr = 1 if any(not (end < x or start > y) for x, y in a) else 0
        rows.append((gid, nuc, asm, vsize, start - centre, end - centre,
                     strand, None, "mcr" if is_mcr else (product or "hypothetical protein"),
                     is_mcr, vidx))

    con.execute("DROP TABLE IF EXISTS group_variant_genes")
    con.execute("CREATE TABLE group_variant_genes (group_id INTEGER, contig TEXT, assembly TEXT,"
                " variant_size INTEGER, rel_start INTEGER, rel_end INTEGER, strand INTEGER,"
                " cluster TEXT, product TEXT, is_mcr INTEGER, variant_idx INTEGER)")
    con.executemany("INSERT INTO group_variant_genes VALUES (?,?,?,?,?,?,?,?,?,?,?)", rows)

    for stmt in ("CREATE INDEX IF NOT EXISTS idx_cg_contig ON contig_group(contig)",
                 "CREATE INDEX IF NOT EXISTS idx_cg_group ON contig_group(group_id)",
                 "CREATE INDEX IF NOT EXISTS idx_cv_contig ON contig_variant(contig)",
                 "CREATE INDEX IF NOT EXISTS idx_cv_group ON contig_variant(group_id)",
                 "CREATE INDEX IF NOT EXISTS idx_gvg_group ON group_variant_genes(group_id)"):
        con.execute(stmt)
    con.commit()

    groups = con.execute("SELECT COUNT(DISTINCT group_id) FROM contig_group").fetchone()[0]
    multi = con.execute("SELECT COUNT(*) FROM (SELECT group_id FROM contig_variant"
                        " GROUP BY group_id HAVING COUNT(DISTINCT variant_idx)>1)").fetchone()[0]
    con.close()
    print(f"loaded {groups:,} groups, {multi:,} with more than one variant,"
          f" {len(rows):,} gene rows (window +/-{flank:,} bp)")


if __name__ == "__main__":
    if len(sys.argv) not in (4, 5):
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3],
         int(sys.argv[4]) if len(sys.argv) == 5 else FLANK)
