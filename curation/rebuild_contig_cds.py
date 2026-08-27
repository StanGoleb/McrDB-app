#!/usr/bin/env python3
"""Rebuild the application's CDS table so it covers every mcr contig.

contig_cds is what the gene track draws: the CDS within a window either side of
the mcr gene. It was built from one of the two GenBank trees, so contigs whose
records live in the other one were absent entirely - not truncated, missing -
and it covered 31,096 of the 34,926 mcr contigs.

The full CDS table now has every contig, so this rebuilds the rendering table
from it, keeping the same window and the same columns the application reads.

Usage: python3 app/curation/rebuild_contig_cds.py data/genomes.sqlite data/cds_full/cds_full.sqlite [window_bp]
"""
import sqlite3
import sys
from collections import defaultdict

WINDOW = 25000


def main(db_path, cds_path, window=WINDOW):
    con = sqlite3.connect(db_path)
    con.execute("ATTACH DATABASE ? AS cf", (cds_path,))

    anchors = defaultdict(list)
    for nuc, s, e in con.execute(
            "SELECT nuc_core, hit_start, hit_end FROM hits "
            "WHERE is_mcr = 1 AND nuc_core IS NOT NULL AND hit_start IS NOT NULL"):
        anchors[nuc].append((s, e))
    print(f"{len(anchors):,} contigs with a located mcr gene")

    before = con.execute("SELECT COUNT(*), COUNT(DISTINCT nuc_core) FROM contig_cds").fetchone()
    con.execute("DROP TABLE IF EXISTS contig_cds")
    con.execute("CREATE TABLE contig_cds (nuc_core TEXT, assembly TEXT, start INTEGER,"
                " end INTEGER, strand INTEGER, product TEXT, protein_id TEXT,"
                " is_mcr INTEGER, cluster TEXT)")

    batch, n = [], 0
    for nuc, asm, start, end, strand, product, protein_id in con.execute(
            "SELECT nuc_core, assembly, start, end, strand, product, protein_id FROM cf.cds"):
        a = anchors.get(nuc)
        if not a:
            continue
        if not any(not (end < lo - window or start > hi + window) for lo, hi in a):
            continue
        is_mcr = 1 if any(not (end < lo or start > hi) for lo, hi in a) else 0
        batch.append((nuc, asm, start, end, strand,
                      "mcr" if is_mcr else (product or "hypothetical protein"),
                      protein_id, is_mcr, None))
        n += 1
        if len(batch) >= 200000:
            con.executemany("INSERT INTO contig_cds VALUES (?,?,?,?,?,?,?,?,?)", batch)
            batch = []
    if batch:
        con.executemany("INSERT INTO contig_cds VALUES (?,?,?,?,?,?,?,?,?)", batch)

    con.execute("CREATE INDEX IF NOT EXISTS idx_contig_cds_nuc ON contig_cds(nuc_core)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_contig_cds_asm ON contig_cds(assembly)")
    con.commit()
    after = con.execute("SELECT COUNT(*), COUNT(DISTINCT nuc_core) FROM contig_cds").fetchone()
    con.close()
    print(f"before: {before[0]:,} CDS over {before[1]:,} contigs")
    print(f"after:  {after[0]:,} CDS over {after[1]:,} contigs  (window +/-{window:,} bp)")


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) == 4 else WINDOW)
