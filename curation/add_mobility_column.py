#!/usr/bin/env python3
"""Record each contig's mobility from the two signatures MOB-suite reports.

MOB-suite has a predicted_mobility field of its own and it answered "-" for all
34,926 contigs, so mob_predicted_mobility is NULL throughout and nothing can be
read from it. The call is made here instead, from the two signatures the same
report does fill:

    relaxase and mate-pair formation  ->  conjugative
    relaxase alone                    ->  mobilizable
    neither                           ->  non-mobilizable

A replicon that encodes both can transfer itself; one with a relaxase alone
needs a conjugative helper in the same cell; one with neither does not move.

The result goes in mcrdb_mobility, not in mob_predicted_mobility: the mob_
columns hold what the tool reported, and overwriting one of them with a value
the tool did not give would make the two indistinguishable later.

Usage: python3 app/curation/add_mobility_column.py data/genomes.sqlite
"""
import sqlite3
import sys
from collections import Counter


def mobility(relaxase, mpf):
    has_rel = bool(relaxase and str(relaxase).strip())
    has_mpf = bool(mpf and str(mpf).strip())
    if has_rel and has_mpf:
        return "conjugative"
    if has_rel:
        return "mobilizable"
    return "non-mobilizable"


def main(db_path):
    con = sqlite3.connect(db_path)
    cols = {r[1] for r in con.execute("PRAGMA table_info(contigs)")}
    if "mcrdb_mobility" not in cols:
        con.execute("ALTER TABLE contigs ADD COLUMN mcrdb_mobility TEXT")

    rows = con.execute(
        "SELECT contig_id, mob_relaxase_type, mob_mpf_type FROM contigs").fetchall()
    updates = [(mobility(rel, mpf), cid) for cid, rel, mpf in rows]
    con.executemany("UPDATE contigs SET mcrdb_mobility=? WHERE contig_id=?", updates)
    con.commit()

    counts = Counter(m for m, _ in updates)
    total = len(updates)
    print(f"[DONE] {total:,} contigs")
    for k in ("conjugative", "mobilizable", "non-mobilizable"):
        print(f"  {k:<16}{counts[k]:>8,}  ({counts[k] / total * 100:4.1f}%)")

    mcr = con.execute(
        "SELECT mcrdb_mobility, COUNT(*) FROM contigs WHERE has_mcr=1 GROUP BY 1").fetchall()
    n = sum(c for _, c in mcr)
    print(f"\n[DONE] of the {n:,} mcr contigs:")
    for k, c in sorted(mcr, key=lambda t: -t[1]):
        print(f"  {k:<16}{c:>8,}  ({c / n * 100:4.1f}%)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
