# Curation scripts

These bring pipeline output into the two SQLite databases the application reads,
and apply the corrections that are decided here rather than upstream. They are
idempotent: running one twice leaves the same result.

Each takes explicit paths, so nothing depends on where it is run from.

## Order

Two of them touch `proteins.sqlite` and are independent of everything else:

```bash
python3 curation/apply_date_corrections.py ../data/proteins.sqlite
python3 curation/add_taxonomy_columns.py    ../data/proteins.sqlite
```

`apply_date_corrections.py` reads `date_corrections.csv` and uses
`normalize_dates.py`, which is a module rather than a script. It takes
`--dry-run`, which reports what it would change without writing, and is worth
using first after editing the CSV. `add_taxonomy_columns.py`
splits `src_organism` into genus and binomial and indexes them, which is what the
bacterium filters query.

The rest touch `genomes.sqlite`, and here the order matters. **`complete_mcr_loci.py`
runs first**, because the two that follow both locate their window on an mcr gene
that has coordinates, and that script is what gives the missing ones coordinates:

```bash
python3 curation/complete_mcr_loci.py          ../data/genomes.sqlite ../data/cds_full/cds_full.sqlite
python3 curation/rebuild_contig_cds.py         ../data/genomes.sqlite ../data/cds_full/cds_full.sqlite
python3 curation/load_neighbourhood_groups.py  ../data/genomes.sqlite ../data/cds_full/cds_full.sqlite ../data/neighborhoods
```

Running `rebuild_contig_cds.py` or `load_neighbourhood_groups.py` before
`complete_mcr_loci.py` silently produces a smaller table: the contigs whose mcr
gene has no coordinates are skipped rather than reported, because there is no
centre to place the window on.

`load_islands.py` reads the island calls straight from the pipeline TSV and does
not depend on any of the above:

```bash
python3 curation/load_islands.py ../data/islands/islands.tsv ../data/genomes.sqlite
```

## After running any of them

Restart the application container so the connections pick up the changed files:

```bash
cd .. && MCRDB_HOST_DATA_DIR=$PWD/data docker compose -f app/docker-compose.yml restart
```

The databases are opened read-only and cached for the life of the process, so a
running server keeps serving the old file until it is restarted.

## build_mmseqs_best_hits.py

```
python3 curation/build_mmseqs_best_hits.py /srv/mcrdb/data/mmseqs_index.sqlite
```

Independent of the others: it reads and writes only `mmseqs_index.sqlite`, so it
can run at any point after the data refresh. Replaces `mmseqs_best_hits` with one
row per family, subfamily and target holding the best identity and coverage.

The table view asks for those numbers every time it shows the closest-homolog
columns. Computing them from `mmseqs_hits` means aggregating up to 3.9 million
rows for a single family, which takes over a second and blocks every other
request for its duration. Requests that set an identity or coverage threshold
still aggregate the raw table, because filtering the hits first can change which
one is best.

## dedupe_tncomp_elements.py

```
python3 curation/dedupe_tncomp_elements.py /srv/mcrdb/data/genomes.sqlite
```

Independent of the others, and safe to re-run: it removes nothing on a database
that is already clean. Each contig's TnComp list arrives with every call repeated
exactly three times, 6,375,978 entries reducing to 2,123,715, duplicated in full
down to the coordinates and the identity. The genome view otherwise reports three
times as many transposons per contig as were found and ships up to 200 kB of
redundant JSON per contig to the browser. mge_elements, loaded separately, is not
affected.

Figures are unaffected either way: they count element families per contig through
a set, so the repeats already collapsed. Verified by recomputing fig15 on both
versions of the database, which gives 23,859 contigs and 51,943 contig-family
pairs before and after.

Run `VACUUM` afterwards to hand the freed pages (around 550 MB) back to the
filesystem.
