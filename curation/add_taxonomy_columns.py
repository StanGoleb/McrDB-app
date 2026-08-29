#!/usr/bin/env python3
"""Derive genus and species columns on the protein table.

src_organism carries the strain designation, so it has 1,055 distinct values for
what is really 68 genera and 255 species. Filtering on the raw string is useless
at that granularity, so the genus and the binomial are split out once, indexed,
and filtered directly.

The binomial is the first two whitespace-separated tokens, which keeps
"Escherichia coli" and drops "O157:H7 str. Sakai". Records identified only to
genus, written "Escherichia sp.", keep the genus and get no species.

Usage: python3 app/curation/add_taxonomy_columns.py data/proteins.sqlite
"""
import sqlite3
import sys


def split_organism(value):
    parts = (value or "").split()
    if not parts:
        return None, None
    genus = parts[0]
    if len(parts) < 2:
        return genus, None
    second = parts[1].strip(".,")
    # "sp.", "spp." and similar are not a species epithet
    if second.lower() in {"sp", "spp", "cf", "aff"}:
        return genus, None
    return genus, f"{genus} {second}"


def main(db_path):
    con = sqlite3.connect(db_path)
    cols = {r[1] for r in con.execute("PRAGMA table_info(proteins)")}
    for name in ("mcrdb_genus", "mcrdb_species"):
        if name not in cols:
            con.execute(f"ALTER TABLE proteins ADD COLUMN {name} TEXT")

    rows = con.execute(
        "SELECT mcrdb_id, src_organism FROM proteins WHERE COALESCE(src_organism,'') <> ''"
    ).fetchall()
    updates = []
    for mcrdb_id, organism in rows:
        genus, species = split_organism(organism)
        updates.append((genus, species, mcrdb_id))
    con.executemany(
        "UPDATE proteins SET mcrdb_genus = ?, mcrdb_species = ? WHERE mcrdb_id = ?", updates)
    con.execute("CREATE INDEX IF NOT EXISTS idx_proteins_genus ON proteins(mcrdb_genus)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_proteins_species ON proteins(mcrdb_species)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_proteins_country ON proteins(src_country)")
    con.commit()

    g = con.execute("SELECT COUNT(DISTINCT mcrdb_genus) FROM proteins WHERE mcrdb_genus IS NOT NULL").fetchone()[0]
    s = con.execute("SELECT COUNT(DISTINCT mcrdb_species) FROM proteins WHERE mcrdb_species IS NOT NULL").fetchone()[0]
    filled = con.execute("SELECT COUNT(*) FROM proteins WHERE mcrdb_genus IS NOT NULL").fetchone()[0]
    con.close()
    print(f"{filled:,} records: {g} genera, {s} species".replace(",", " "))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
