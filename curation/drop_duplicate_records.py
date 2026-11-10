#!/usr/bin/env python3
"""Remove the duplicate records listed in duplicate_records.tsv.

Each row names a record that repeats an observation already in the database,
the record that stays for it, and the stage 04 rule that makes it a duplicate:

  twin records of one sequence                    102
  twin records of one assembly                     43
  RefSeqGene copy of a gene already on a genome     5
  repeat across the contigs of one assembly         1

The twins of one sequence are the INSDC copies of RefSeq loci whose start codon
RefSeq moved, so the two share the stop codon and differ by a few codons at the
start. The twins of one assembly are the same locus under a RefSeq accession the
nucleotide core cannot reach, because RefSeq renamed the complete replicon
(CP... to NC...) or scaffolded the WGS contigs. They are paired on the assembly
core together with one protein sequence or one shared stop codon, and only where
the RefSeq copy of the deposit carries every mcr locus the INSDC copy carries,
so no observation is lost. The list comes from figure_drafts/pairs_insdc_refseq.py.

The removed record's accessions are merged into the cross-reference columns of
the record that stays, as stage 04 does, so nothing is lost, only collapsed.
Rows go from proteins, proteins_genome_link and proteins_fts. Removes nothing
on a database that has already been through it.

Usage: python3 app/curation/drop_duplicate_records.py data/proteins.sqlite
"""
import csv
import json
import sqlite3
import sys
from pathlib import Path

LIST = Path(__file__).with_name("duplicate_records.tsv")
XREF = (
    "mcrdb_source_protein_accessions",
    "mcrdb_source_nucleotide_accessions",
    "mcrdb_source_dbs",
)


def merged(a, b):
    return json.dumps(sorted(set(json.loads(a or "[]")) | set(json.loads(b or "[]"))))


def main(db_path):
    rows = list(csv.DictReader(open(LIST), delimiter="\t"))
    con = sqlite3.connect(db_path)
    present = {
        r[0] for r in con.execute("SELECT mcrdb_id FROM proteins")
    }
    todo = [r for r in rows if r["mcrdb_id"] in present]
    print(f"listed {len(rows)}, present {len(todo)}")
    if not todo:
        return

    missing = [r["kept_mcrdb_id"] for r in todo if r["kept_mcrdb_id"] not in present]
    if missing:
        raise SystemExit(f"kept record not in the database: {missing[:5]}")

    cols = ", ".join(XREF)
    with con:
        for r in todo:
            gone = con.execute(f"SELECT {cols} FROM proteins WHERE mcrdb_id=?", (r["mcrdb_id"],)).fetchone()
            kept = con.execute(f"SELECT {cols} FROM proteins WHERE mcrdb_id=?", (r["kept_mcrdb_id"],)).fetchone()
            con.execute(
                f"UPDATE proteins SET {', '.join(c + '=?' for c in XREF)} WHERE mcrdb_id=?",
                [merged(k, g) for k, g in zip(kept, gone)] + [r["kept_mcrdb_id"]],
            )
            for table, key in (("proteins", "mcrdb_id"),
                               ("proteins_genome_link", "protein_id"),
                               ("proteins_fts", "mcrdb_id")):
                con.execute(f"DELETE FROM {table} WHERE {key}=?", (r["mcrdb_id"],))

    n = con.execute("SELECT count(*) FROM proteins").fetchone()[0]
    print(f"removed {len(todo)}, proteins now {n:,}")


if __name__ == "__main__":
    main(sys.argv[1])
