#!/usr/bin/env python3
"""Mark the contig rows that are a second copy of a contig already present.

NCBI keeps the same physical assembly under two accessions, a GenBank GCA_ and a
RefSeq GCF_, and the contigs inside them get separate accessions too: CP000447.1
and NC_008345.1 are the same 4,845,257 bp sequence. Both are loaded, so the
contig table holds each such contig twice and any count over it is inflated. It
is the same double bookkeeping the IPG deduplication removes at stage 04, which
the genome database never applied.

A pair is treated as one contig when the two rows sit under the same numeric
assembly core, have the same length, and one comes from a GCA_ accession while
the other comes from GCF_. Of 5,204 such pairs among the mcr contigs, 5,202 also
agree on the number of mcr genes and the geNomad class, so the criterion is not
doing any guessing. The RefSeq row is kept, matching the preference the protein
deduplication already uses.

Nothing is deleted. A `redundant_of` column names the row kept in its place, so
counts can exclude the copies while every row stays available.

Usage: python3 app/curation/mark_refseq_twins.py data/genomes.sqlite
"""
import sqlite3
import sys
from collections import defaultdict


def asm_core(accession):
    parts = (accession or "").split("_")
    return parts[1].split(".")[0] if len(parts) > 1 else accession


def main(db_path):
    con = sqlite3.connect(db_path)
    cols = {r[1] for r in con.execute("PRAGMA table_info(contigs)")}
    if "redundant_of" not in cols:
        con.execute("ALTER TABLE contigs ADD COLUMN redundant_of TEXT")
    con.execute("UPDATE contigs SET redundant_of = NULL")

    groups = defaultdict(list)
    for nuc, asm, length in con.execute("SELECT nuc_core, assembly_id, length FROM contigs"):
        groups[(asm_core(asm), length)].append((nuc, (asm or "")[:3]))

    marks = []
    for members in groups.values():
        if len(members) != 2:
            continue
        kinds = {k for _, k in members}
        if kinds != {"GCA", "GCF"}:
            continue
        keep = next(n for n, k in members if k == "GCF")
        drop = next(n for n, k in members if k == "GCA")
        marks.append((keep, drop))

    con.executemany("UPDATE contigs SET redundant_of = ? WHERE nuc_core = ?", marks)
    con.execute("CREATE INDEX IF NOT EXISTS idx_contigs_redundant ON contigs(redundant_of)")

    # The same pairing on the assembly table. Resolving it in the query instead
    # means a correlated subquery per row, which took the genome listing from
    # milliseconds to two minutes.
    acols = {r[1] for r in con.execute("PRAGMA table_info(assemblies)")}
    for col, decl in (("asm_core", "TEXT"), ("is_primary", "INTEGER"), ("paired_accession", "TEXT")):
        if col not in acols:
            con.execute(f"ALTER TABLE assemblies ADD COLUMN {col} {decl}")

    by_core = defaultdict(list)
    for (acc,) in con.execute("SELECT assembly_id FROM assemblies"):
        by_core[asm_core(acc)].append(acc)

    updates = []
    for core, accs in by_core.items():
        # RefSeq first, matching the preference the protein deduplication uses.
        primary = sorted(accs, key=lambda a: (0 if a.startswith("GCF_") else 1, a))[0]
        for acc in accs:
            other = [x for x in accs if x != acc]
            updates.append((core, 1 if acc == primary else 0, ",".join(other) or None, acc))
    con.executemany(
        "UPDATE assemblies SET asm_core=?, is_primary=?, paired_accession=? WHERE assembly_id=?", updates)
    con.execute("CREATE INDEX IF NOT EXISTS idx_assemblies_primary ON assemblies(is_primary)")
    con.commit()

    arows = con.execute("SELECT COUNT(*) FROM assemblies").fetchone()[0]
    aprim = con.execute("SELECT COUNT(*) FROM assemblies WHERE is_primary=1").fetchone()[0]
    print(f"assemblies: {arows:,} rows, {aprim:,} distinct assemblies")

    total = con.execute("SELECT COUNT(*) FROM contigs").fetchone()[0]
    primary = con.execute("SELECT COUNT(*) FROM contigs WHERE redundant_of IS NULL").fetchone()[0]
    mcr = con.execute("SELECT COUNT(*) FROM contigs WHERE has_mcr = 1").fetchone()[0]
    mcr_primary = con.execute("SELECT COUNT(*) FROM contigs WHERE has_mcr = 1 AND redundant_of IS NULL").fetchone()[0]
    con.close()
    print(f"marked {len(marks):,} rows as a second copy")
    print(f"contigs: {total:,} rows, {primary:,} distinct sequences")
    print(f"mcr contigs: {mcr:,} rows, {mcr_primary:,} distinct sequences")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
