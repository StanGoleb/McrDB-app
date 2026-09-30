#!/usr/bin/env python3
"""Add the taxonomic identity the deposits carry but the pipeline never read.

Four things happen here.

  src_taxid      parsed out of src_db_xref, which already holds
                 taxon:N on every record. Nothing is fetched for this.

  src_lineage    the ORGANISM block as deposited, joined from the TSV that
                 pipeline/jobs/extract_lineage.py reads off the GenBank files.

  ranks          mcrdb_phylum / _class / _order / _family, read out of that
                 lineage. Rank is not stored in a GenBank lineage, so family
                 and order are taken by their suffixes, which are governed by
                 the nomenclature codes, and class and phylum by position
                 relative to them. A lineage that does not yield a rank leaves
                 that column NULL rather than guessing.

  a check        the last element of a lineage is the genus, and mcrdb_genus
                 was split off the organism string by an unrelated route, so
                 the two are compared and the disagreements reported. This is
                 the only independent test of the genus assignment there is.

Usage: python3 app/curation/add_lineage_columns.py data/proteins.sqlite lineage.tsv
"""
import csv
import re
import sqlite3
import sys
from collections import Counter

COLUMNS = [("src_taxid", "INTEGER"), ("src_lineage", "TEXT"),
           ("mcrdb_phylum", "TEXT"), ("mcrdb_class", "TEXT"),
           ("mcrdb_order", "TEXT"), ("mcrdb_family", "TEXT")]

# NCBI writes a lineage without ranks. Family and order carry the suffixes the
# nomenclature codes require, so those two can be read directly. Class and
# phylum have no such suffix - bacterial classes end in -ia, -i and -es alike -
# so they are taken by position instead: a lineage runs domain, clades, phylum,
# class, order, family, genus, which fixes them as the two elements above the
# order.
RE_FAMILY = re.compile(r"aceae$")
RE_ORDER = re.compile(r"ales$")
DOMAINS = {"Bacteria", "Archaea", "Eukaryota", "Viruses"}
# Placeholders NCBI puts where a taxon would go. They are not taxa and must not
# be read as one.
RE_PLACEHOLDER = re.compile(
    r"(environmental samples|artificial sequences|vectors|other sequences"
    r"|incertae sedis|unclassified|complex$|group$)", re.I)
# Phylum names validly published since 2021 end in -ota. One record here still
# carries the pre-2021 name, which would otherwise count as its own phylum.
PHYLUM_SYNONYM = {"Proteobacteria": "Pseudomonadota"}


def core(acc):
    """Accession without the RefSeq prefix and without the version."""
    a = re.sub(r"^(NZ_|NC_|NG_)", "", (acc or "").strip())
    return re.sub(r"\.\d+$", "", a)


def ranks_from(lineage):
    """(phylum, class, order, family) from an ordered NCBI lineage."""
    parts = [p.strip().rstrip(".") for p in (lineage or "").split(";") if p.strip()]
    if not parts:
        return None, None, None, None
    family = next((p for p in parts if RE_FAMILY.search(p)), None)
    order = next((p for p in parts if RE_ORDER.search(p)), None)
    phylum = klass = None
    if order:
        above = [p for p in parts[:parts.index(order)] if p not in DOMAINS]
        # NCBI inserts unranked clades ("Pseudomonadati") above the phylum, so
        # count back from the order rather than forward from the domain.
        if len(above) >= 1:
            klass = above[-1]
        if len(above) >= 2:
            phylum = above[-2]
    else:
        # A lineage that stops short of an order - "Gammaproteobacteria
        # bacterium" and the like - still names a class and a phylum, and
        # dropping both because the anchor is missing throws away the only
        # placement those records have.
        rest = [p for p in parts if p not in DOMAINS and not RE_PLACEHOLDER.search(p)]
        if rest:
            if rest[-1].endswith("ota"):
                phylum = rest[-1]
            else:
                klass = rest[-1]
                phylum = next((p for p in reversed(rest[:-1]) if p.endswith("ota")), None)
    if phylum in PHYLUM_SYNONYM:
        phylum = PHYLUM_SYNONYM[phylum]
    return phylum, klass, order, family


def main(db_path, tsv_path):
    lineage_by_core = {}
    with open(tsv_path, newline="") as fh:
        for r in csv.DictReader(fh, delimiter="\t"):
            lineage_by_core[core(r["nucleotide"])] = r["lineage"]
    print(f"[INFO] lineage for {len(lineage_by_core):,} accessions")

    con = sqlite3.connect(db_path)
    have = {r[1] for r in con.execute("PRAGMA table_info(proteins)")}
    for name, typ in COLUMNS:
        if name not in have:
            con.execute(f"ALTER TABLE proteins ADD COLUMN {name} {typ}")
    con.commit()

    rows = con.execute(
        "SELECT rowid, src_db_xref, src_nucleotide_accession, mcrdb_genus FROM proteins").fetchall()
    updates, stats, mismatch = [], Counter(), Counter()
    for rowid, xref, nuc, genus in rows:
        m = re.search(r"taxon:(\d+)", xref or "")
        taxid = int(m.group(1)) if m else None
        lineage = lineage_by_core.get(core(nuc))
        phylum, klass, order, family = ranks_from(lineage)

        stats["taxid"] += taxid is not None
        stats["lineage"] += bool(lineage)
        for k, v in (("phylum", phylum), ("class", klass), ("order", order), ("family", family)):
            stats[k] += v is not None

        if lineage and genus:
            # The deepest element is not always the genus: NCBI inserts species
            # complexes and groups below it ("Enterobacter cloacae complex"),
            # which are not what mcrdb_genus holds. Walk up past them.
            deepest = next(
                (p for p in reversed([q.strip().rstrip(".") for q in lineage.split(";") if q.strip()])
                 if not RE_PLACEHOLDER.search(p)), None)
            stats["genus_checked"] += 1
            if deepest == genus:
                stats["genus_agree"] += 1
            else:
                mismatch[(genus, deepest)] += 1

        updates.append((taxid, lineage, phylum, klass, order, family, rowid))

    con.executemany(
        "UPDATE proteins SET src_taxid=?, src_lineage=?, mcrdb_phylum=?, "
        "mcrdb_class=?, mcrdb_order=?, mcrdb_family=? WHERE rowid=?", updates)
    con.commit()

    n = len(rows)
    print(f"[DONE] {n:,} records")
    for k in ("taxid", "lineage", "phylum", "class", "order", "family"):
        print(f"  {k:<8} {stats[k]:>7,}  ({stats[k]/n*100:5.1f}%)")
    if stats["genus_checked"]:
        agree = stats["genus_agree"] / stats["genus_checked"] * 100
        print(f"\n[CHECK] genus from the organism string against the lineage: "
              f"{stats['genus_agree']:,}/{stats['genus_checked']:,} agree ({agree:.2f}%)")
        for (a, b), c in mismatch.most_common(10):
            print(f"    {c:>6,}  split says {a!r}, lineage says {b!r}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
