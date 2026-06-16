#!/usr/bin/env python3
"""One-shot: rename proteins.sqlite mcrdb_mcr_{family,subfamily} -> src_mcr_{family,subfamily}.

These columns are parsed from the NCBI product_name header (source signal), so they
take the src_ prefix; closest_* stay mcrdb_ (our MMseqs call). Idempotent.
Usage: python3 scripts/rename_mcr_cols.py <path-to-proteins.sqlite>
"""
import sqlite3
import sys

p = sys.argv[1] if len(sys.argv) > 1 else "public/data/api/proteins.sqlite"
c = sqlite3.connect(p)
cols = [r[1] for r in c.execute("PRAGMA table_info(proteins)")]
if "mcrdb_mcr_family" in cols:
    c.execute("ALTER TABLE proteins RENAME COLUMN mcrdb_mcr_family TO src_mcr_family")
if "mcrdb_mcr_subfamily" in cols:
    c.execute("ALTER TABLE proteins RENAME COLUMN mcrdb_mcr_subfamily TO src_mcr_subfamily")
idx = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='proteins'")]
for old, new, col in [("idx_mcrdb_mcr_family", "idx_src_mcr_family", "src_mcr_family"),
                      ("idx_mcrdb_mcr_subfamily", "idx_src_mcr_subfamily", "src_mcr_subfamily")]:
    if old in idx:
        c.execute(f"DROP INDEX {old}")
        c.execute(f"CREATE INDEX {new} ON proteins({col})")
c.commit()
cols = [r[1] for r in c.execute("PRAGMA table_info(proteins)")]
print("src_mcr_family:", "src_mcr_family" in cols,
      "| src_mcr_subfamily:", "src_mcr_subfamily" in cols,
      "| old gone:", "mcrdb_mcr_family" not in cols)
print("indexes:", sorted(r[0] for r in c.execute(
    "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='proteins'")))
print("sample:", c.execute(
    "SELECT src_mcr_family, src_mcr_subfamily FROM proteins "
    "WHERE src_mcr_family IS NOT NULL AND src_mcr_family<>'' LIMIT 3").fetchall())
c.close()
