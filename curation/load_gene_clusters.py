#!/usr/bin/env python3
"""Attach orthologue clusters and real mcr labels to the neighbourhood drawings.

Two things the drawings were missing.

Genes were drawn without a cluster, so every gene except mcr came out the same
grey and the reader could not see which genes recur across loci. Stage 37
clusters the neighbourhood proteins at four identity levels; this loads all four
so the viewer can choose how similar two genes must be to count as the same
gene. One level is not enough: at 60% a cluster can hold genes of different
function, at 90% the same gene splits across variants, and which is right
depends on what is being compared.

The mcr gene itself was labelled just "mcr", losing the family and subfamily
that the rest of the application reports. It is now labelled from the annotation
already stored in `hits`.

Usage: python3 app/curation/load_gene_clusters.py data/genomes.sqlite data/flankseq
"""
import csv
import sqlite3
import sys
from pathlib import Path

LEVELS = ("90", "80", "70", "60")


def read_clusters(flank_dir):
    """gene id -> {level: representative gene id}"""
    out = {}
    for lv in LEVELS:
        path = flank_dir / f"clust_id{lv}_cluster.tsv"
        if not path.exists():
            sys.exit(f"missing {path} - run pipeline/37_flankseq_cluster_levels.sh first")
        with open(path) as fh:
            for rep, member in csv.reader(fh, delimiter="\t"):
                out.setdefault(member, {})[lv] = rep
    return out


def read_meta(flank_dir):
    """nuc_core -> list of (start, end, gene id), sorted by start.

    The two gene tables were built from different CDS extractions, so the same
    gene can be recorded a few hundred bases apart. Matching on exact
    coordinates therefore drops more than half of one table, and genes are
    matched by overlap instead.
    """
    out = {}
    with open(flank_dir / "flank_meta.tsv") as fh:
        for r in csv.DictReader(fh, delimiter="\t"):
            out.setdefault(r["nuc_core"], []).append(
                (int(r["start"]), int(r["end"]), r["gene"]))
    for v in out.values():
        v.sort()
    return out


# A gene is the same gene when the two records overlap over most of their
# length; anything less is a different neighbour that happens to sit close by.
MIN_OVERLAP = 0.5


def match_gene(genes, start, end):
    """Best-overlapping gene id on this contig, or None."""
    best, best_frac = None, MIN_OVERLAP
    for gs, ge, gid in genes:
        if ge < start:
            continue
        if gs > end:
            break
        overlap = min(ge, end) - max(gs, start)
        if overlap <= 0:
            continue
        frac = overlap / max(1, min(ge - gs, end - start))
        if frac > best_frac:
            best, best_frac = gid, frac
    return best


def main(db_path, flank_dir):
    flank_dir = Path(flank_dir)
    clusters = read_clusters(flank_dir)
    meta = read_meta(flank_dir)
    print(f"read {sum(len(v) for v in meta.values()):,} genes on {len(meta):,} contigs, "
          f"{len(clusters):,} with a cluster at one or more levels")

    con = sqlite3.connect(db_path)

    # mcr anchor per contig, the same midpoint the gene rows were placed against
    anchors = {}
    for nuc, s, e in con.execute(
            "SELECT nuc_core, hit_start, hit_end FROM hits "
            "WHERE is_mcr=1 AND hit_start IS NOT NULL"):
        anchors.setdefault(nuc, []).append((s, e))

    # Label for the mcr gene itself, in the same four states the table uses.
    #
    # A question mark marks the level the source did not give, and the dash marks
    # the slot a family would occupy: "mcr-1.?" is a known family with an
    # unresolved subfamily, "mcr-?" is called mcr with no family named, and
    # "mcr?" is a record the source never called mcr, found by the reference
    # search. The label is built from the source only, so the drawing never
    # presents our own call as the depositor's.
    def missing(v):
        return v is None or v in ("", "missing", "None")

    products = {}
    for nuc, prod in con.execute(
            "SELECT nuc_core, gene_label FROM hits WHERE is_mcr=1"):
        products.setdefault(nuc, prod or "")

    labels = {}
    for nuc, fam, sub in con.execute(
            "SELECT nuc_core, mcr_family, mcr_subfamily FROM hits WHERE is_mcr=1"):
        if nuc in labels:
            continue
        if not missing(fam) and not missing(sub):
            labels[nuc] = sub
        elif not missing(fam):
            labels[nuc] = f"{fam}.?"
        elif "mcr" in products.get(nuc, "").lower():
            labels[nuc] = "mcr-?"
        else:
            labels[nuc] = "mcr?"

    # neighborhood_genes belonged to the superseded text grouping and may be gone.
    tables = [t for (t,) in con.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('group_variant_genes','neighborhood_genes')")]
    for table in tables:
        contig_col = "contig"
        cols = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
        for lv in LEVELS:
            if f"cluster{lv}" not in cols:
                con.execute(f"ALTER TABLE {table} ADD COLUMN cluster{lv} TEXT")

        rows = con.execute(
            f"SELECT rowid, {contig_col}, rel_start, rel_end, is_mcr FROM {table}").fetchall()
        updates, hit, labelled = [], 0, []
        for rowid, nuc, rs, re_, is_mcr in rows:
            a = anchors.get(nuc)
            if not a:
                continue
            lo, hi = a[0]
            centre = (lo + hi) // 2
            gid = match_gene(meta.get(nuc, ()), rs + centre, re_ + centre)
            if gid:
                c = clusters.get(gid, {})
                updates.append((c.get("90"), c.get("80"), c.get("70"), c.get("60"), rowid))
                hit += 1
            if is_mcr and nuc in labels:
                labelled.append((labels[nuc], rowid))

        con.executemany(
            f"UPDATE {table} SET cluster90=?, cluster80=?, cluster70=?, cluster60=? WHERE rowid=?",
            updates)
        con.executemany(f"UPDATE {table} SET product=? WHERE rowid=?", labelled)
        con.commit()
        print(f"{table}: {hit:,} of {len(rows):,} gene rows matched a cluster, "
              f"{len(labelled):,} mcr genes labelled with their subfamily")

    for table in tables:
        for lv in LEVELS:
            con.execute(f"CREATE INDEX IF NOT EXISTS idx_{table}_c{lv} ON {table}(cluster{lv})")
    con.commit()
    con.close()


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
