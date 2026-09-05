#!/usr/bin/env python3
"""Repair the mcr rows in group_variant_genes that span the whole contig.

The synteny drawing places every gene relative to the centre of the mcr gene it
is drawn around. For 314 of 5,842 mcr rows the extent is not the gene's but the
contig's, matching the contig length exactly: NZ_CP029059 carries a 61,917 bp
"gene" on a 61,917 bp contig where the real mcr-1.1 is 1,626 bp. That is the
GenBank source feature, which covers the whole record, taken in place of the CDS.
Drawn, it becomes a bar across the entire neighbourhood with every flanking gene
underneath it.

Only the extent is wrong. The centre is right: rel_start is the source feature's
start minus the centre, and the source feature starts at zero, so the centre is
simply -rel_start, and it agrees with the CDS table. The flanking genes are
therefore placed correctly and only the mcr bar needs its width back.

The true coordinates are in contig_cds, which was built separately and has the
gene at its real length. This takes the mcr CDS whose midpoint matches the
centre and rewrites rel_start and rel_end to that gene's half-length either side,
which is the form every correct row already has (-813 and 813 for a 1,626 bp
gene).

Rows are matched by extent, so re-running on a repaired database does nothing.

Usage: python3 app/curation/fix_mcr_extent.py data/genomes.sqlite [--dry-run]
"""
import sqlite3
import sys

# No real mcr gene approaches this. The longest correct one in the table is
# 2,757 bp; the shortest broken one is 11,708.
MAX_MCR_BP = 10_000


def bare(contig):
    for prefix in ("NZ_", "NC_", "NG_"):
        if contig.startswith(prefix):
            return contig[len(prefix):]
    return contig


def main(db_path, dry_run):
    con = sqlite3.connect(db_path)

    broken = con.execute(
        """SELECT rowid, contig, rel_start, rel_end FROM group_variant_genes
           WHERE is_mcr = 1 AND (rel_end - rel_start) > ?""",
        (MAX_MCR_BP,),
    ).fetchall()

    updates, unmatched = [], []
    for rowid, contig, rel_start, _rel_end in broken:
        centre = -rel_start
        genes = con.execute(
            "SELECT start, end FROM contig_cds WHERE nuc_core = ? AND is_mcr = 1",
            (bare(contig),),
        ).fetchall()
        # The contig can carry more than one mcr gene; take the one this locus is
        # centred on, and only if the midpoints agree closely.
        best = min(genes, key=lambda g: abs((g[0] + g[1]) // 2 - centre), default=None)
        if best is None or abs((best[0] + best[1]) // 2 - centre) > 100:
            unmatched.append(contig)
            continue
        half = (best[1] - best[0]) // 2
        updates.append((-half, (best[1] - best[0]) - half, rowid))

    print(f"  rows spanning the whole contig : {len(broken)}")
    print(f"  repaired from contig_cds       : {len(updates)}")
    print(f"  no matching CDS                : {len(unmatched)}")
    if unmatched:
        print("    " + ", ".join(sorted(set(unmatched))[:8]))
    if dry_run:
        print("  dry run, nothing written")
        return

    con.executemany(
        "UPDATE group_variant_genes SET rel_start = ?, rel_end = ? WHERE rowid = ?", updates)
    con.commit()
    con.close()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    main(args[0], "--dry-run" in sys.argv)
