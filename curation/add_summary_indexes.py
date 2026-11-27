#!/usr/bin/env python3
"""Add the covering indexes the application's summary queries read from.

The landing page, the map, the facets and the neighbourhood browser each count
over a whole table. Without an index such a count reads the table page by page,
between 58 MiB and 1.8 GiB of it, and on storage with slow random reads that is
tens of seconds during which the single-threaded server answers nothing else.
Each index below holds exactly the columns one of those counts needs, so the
count reads the index instead: a few MiB, on any storage. The contigs of one
arrangement of a neighbourhood group are listed from indexes in the same way.

The indexes change no row. They travel inside the database files, so a copy of
the data on another server is fast without any step there.

The databases carry no planner statistics, so an index is chosen by its shape
alone. Each partial index therefore leads with the column its own condition
fixes: the planner then sees an equality it can use on a covering index and
prefers it to the older single-column index on the same flag.

Idempotent: an index that exists with the definition below is left alone, and
one that exists with another definition is rebuilt.

Usage: python3 app/curation/add_summary_indexes.py data/proteins.sqlite data/genomes.sqlite
"""
import sqlite3
import sys

PROTEINS = [
    # Records per country and family: the map.
    "CREATE INDEX IF NOT EXISTS idx_proteins_country_family ON proteins(src_country, src_mcr_family)",
]

GENOMES = [
    # Class, length, assembly and replicon type of the mcr contigs: the facets
    # and the contig length histogram. 35 thousand of 3.3 million contigs carry
    # mcr.
    "CREATE INDEX IF NOT EXISTS idx_contigs_mcr_summary "
    "ON contigs(has_mcr, genomad_classification, length, assembly_id, mob_rep_type) WHERE has_mcr = 1",
    # Resistance and metal calls on the mcr contigs: the landing page.
    "CREATE INDEX IF NOT EXISTS idx_hits_mcr_contig_calls "
    "ON hits(amr_gene, metgene_gene) WHERE contig_class = 'mcr_contig'",
    # The mcr family and subfamily on each contig: neighbourhood groups by
    # family, and the contigs of one arrangement.
    "CREATE INDEX IF NOT EXISTS idx_hits_mcr_by_contig "
    "ON hits(is_mcr, nuc_core, mcr_family, mcr_subfamily, closest_subfamily) WHERE is_mcr = 1",
    # Attributes of an mcr contig by accession: the contigs of one arrangement.
    "CREATE INDEX IF NOT EXISTS idx_contigs_mcr_by_contig "
    "ON contigs(has_mcr, nuc_core, length, genomad_classification, mob_rep_type, mcr_genes_count) "
    "WHERE has_mcr = 1",
    # Contigs of one arrangement of one group.
    "CREATE INDEX IF NOT EXISTS idx_cv_group_variant ON contig_variant(group_id, variant_idx, assembly, contig)",
    # Gene products per neighbourhood group: the neighbourhood browser.
    "CREATE INDEX IF NOT EXISTS idx_gvg_products ON group_variant_genes(group_id, product) WHERE is_mcr = 0",
    # Flanking genes other than mcr: the landing page.
    "CREATE INDEX IF NOT EXISTS idx_cds_not_mcr ON contig_cds(is_mcr)",
]


def apply(path, statements):
    db = sqlite3.connect(path)
    added = rebuilt = 0
    for sql in statements:
        name = sql.split()[5]
        wanted = sql.replace(" IF NOT EXISTS", "")
        row = db.execute("SELECT sql FROM sqlite_master WHERE type='index' AND name=?", (name,)).fetchone()
        if row and row[0] == wanted:
            continue
        if row:
            db.execute(f"DROP INDEX {name}")
            rebuilt += 1
        else:
            added += 1
        db.execute(wanted)
    db.commit()
    db.close()
    print(f"{path}: {added} added, {rebuilt} rebuilt, {len(statements) - added - rebuilt} already present")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    apply(sys.argv[1], PROTEINS)
    apply(sys.argv[2], GENOMES)
