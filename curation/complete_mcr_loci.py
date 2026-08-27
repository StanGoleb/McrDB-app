#!/usr/bin/env python3
"""Add the mcr loci the hit table is missing.

A contig is flagged has_mcr when the Identical Protein Group report links an mcr
protein record to it. It gets a row in `hits` with is_mcr=1 only when the exact
(protein accession, contig) pair also turns up in the annotation locus map. Those
two do not always meet, and 1,013 contigs ended up flagged as carrying mcr with
no located mcr gene - which is why the contig count came out higher than the gene
count, an ordering that cannot be right.

The flags are not the error. 989 of those contigs carry a CDS annotated as mcr or
as a phosphoethanolamine transferase, so the gene really is there; what is missing
is its row. This inserts one row per such CDS, taken from the full CDS table with
its real coordinates, so positional analyses can reach them.

Rows added here carry protein_key = 'CDS_COMPLETED' so they can always be told
apart from loci that came through the annotation join.

Usage: python3 app/curation/complete_mcr_loci.py data/genomes.sqlite data/cds_full/cds_full.sqlite
"""
import sqlite3
import sys

MARK = "CDS_COMPLETED"


def main(db_path, cds_path):
    con = sqlite3.connect(db_path)
    con.execute("ATTACH DATABASE ? AS cf", (cds_path,))

    existing = con.execute(
        "SELECT COUNT(*) FROM hits WHERE protein_key = ?", (MARK,)).fetchone()[0]
    if existing:
        con.execute("DELETE FROM hits WHERE protein_key = ?", (MARK,))
        print(f"removed {existing:,} rows from a previous run")

    have = {n for (n,) in con.execute("SELECT DISTINCT nuc_core FROM hits WHERE is_mcr = 1")}
    flagged = {n: (a, c, cl) for n, a, c, cl in con.execute(
        "SELECT nuc_core, assembly_id, contig_id, contig_class FROM contigs WHERE has_mcr = 1")}
    missing = {n: v for n, v in flagged.items() if n not in have}
    print(f"{len(missing):,} flagged contigs without a located mcr gene")

    rows = con.execute(
        "SELECT nuc_core, start, end, product, protein_id FROM cf.cds "
        "WHERE LOWER(product) LIKE '%mcr%' OR LOWER(product) LIKE '%phosphoethanolamine%'"
    ).fetchall()

    seq = con.execute("SELECT COUNT(*) FROM hits").fetchone()[0]
    add, seen = [], set()
    for nuc, start, end, product, prot in rows:
        if nuc not in missing:
            continue
        seq += 1
        asm, contig_id, contig_class = missing[nuc]
        add.append((
            f"hit_completed_{seq:012d}", asm or nuc, asm, contig_id, nuc,
            contig_class, MARK, prot, int(start), int(end), 1, 0, 0,
            (product or "mcr")[:120],
        ))
        seen.add(nuc)

    con.executemany(
        "INSERT INTO hits (hit_uid, assembly_id_or_contig, assembly_id, contig_id, nuc_core,"
        " contig_class, protein_key, protein_accession, hit_start, hit_end,"
        " is_mcr, is_arg, is_mrg, gene_label)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", add)
    con.commit()

    genes = con.execute("SELECT COUNT(*) FROM hits WHERE is_mcr = 1").fetchone()[0]
    contigs = con.execute(
        "SELECT COUNT(DISTINCT nuc_core) FROM hits WHERE is_mcr = 1").fetchone()[0]
    flagged_n = len(flagged)
    con.close()
    print(f"added {len(add):,} mcr loci over {len(seen):,} contigs")
    print(f"mcr gene rows: {genes:,}   contigs with a located mcr gene: {contigs:,}"
          f"   contigs flagged has_mcr: {flagged_n:,}")
    if genes < flagged_n:
        print("WARNING: gene rows still below the flagged contig count")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
