# Curation scripts

Bring pipeline output into the two SQLite databases the application reads, and
apply the corrections decided here rather than upstream. All are idempotent and
take explicit paths.

## Order

`proteins.sqlite`, independent of everything else:

```bash
python3 curation/apply_date_corrections.py ../data/proteins.sqlite
python3 curation/add_taxonomy_columns.py   ../data/proteins.sqlite
python3 curation/normalise_taxonomy.py     ../data/proteins.sqlite
python3 curation/add_lineage_columns.py    ../data/proteins.sqlite lineage.tsv
python3 curation/clamp_coverage.py         ../data/proteins.sqlite
python3 curation/drop_duplicate_records.py ../data/proteins.sqlite
```

`genomes.sqlite`, in this order - **`complete_mcr_loci.py` first**, because the
two that follow place their window on an mcr gene with coordinates and that
script is what supplies the missing ones. Run out of order they silently produce
a smaller table, skipping those contigs rather than reporting them:

```bash
python3 curation/complete_mcr_loci.py          ../data/genomes.sqlite ../data/cds_full/cds_full.sqlite
python3 curation/rebuild_contig_cds.py         ../data/genomes.sqlite ../data/cds_full/cds_full.sqlite
python3 curation/load_neighbourhood_groups.py  ../data/genomes.sqlite ../data/cds_full/cds_full.sqlite ../data/neighborhoods
python3 curation/load_gene_clusters.py         ../data/genomes.sqlite ../data/neighborhoods/flankseq
python3 curation/fix_mcr_extent.py             ../data/genomes.sqlite
```

Independent of the above:

```bash
python3 curation/add_mobility_column.py     ../data/genomes.sqlite
python3 curation/load_islands.py            ../data/islands/islands.tsv ../data/genomes.sqlite
python3 curation/dedupe_tncomp_elements.py  ../data/genomes.sqlite
python3 curation/build_mmseqs_best_hits.py  ../data/mmseqs_index.sqlite
```

Then restart the container: the databases are opened read-only and cached for the
life of the process, so a running server keeps serving the old file.

```bash
cd .. && MCRDB_HOST_DATA_DIR=$PWD/data docker compose -f app/docker-compose.yml restart
```

## What each does

| script | database | effect |
|--------|----------|--------|
| `apply_date_corrections.py` | proteins | applies `date_corrections.csv` through `normalize_dates.py`; `--dry-run` reports without writing |
| `add_taxonomy_columns.py` | proteins | splits `src_organism` into genus and binomial, and indexes them |
| `normalise_taxonomy.py` | proteins | repairs the 66 records whose organism string does not begin with a genus: recovers the genus where one is present but not first, clears the field where the string names a vector, a metagenome or a taxon above genus rank |
| `clamp_coverage.py` | proteins | caps reported coverage at 100%. MMseqs2 counts gap columns in the alignment length, so an end-to-end query with an insertion returns just over 100; eight records sat between 100 and 100.75. Alignments untouched |
| `drop_duplicate_records.py` | proteins | removes the 108 records listed in `duplicate_records.tsv`, each a repeat of an observation already in the database under a stage 04 rule: 102 INSDC twins of RefSeq loci whose start codon RefSeq moved, 5 RefSeqGene copies of a gene already on a genome, 1 locus repeated on two contigs of one assembly. The removed accessions are merged into the cross-references of the record that stays. Rows go from `proteins`, `proteins_genome_link` and `proteins_fts` |
| `complete_mcr_loci.py` | genomes | gives coordinates to mcr genes that have none, from the full CDS table |
| `rebuild_contig_cds.py` | genomes | rebuilds the windowed CDS table the gene maps are drawn from |
| `load_neighbourhood_groups.py` | genomes | loads the grouping: `contig_group`, `contig_variant`, `group_variant_genes` |
| `load_gene_clusters.py` | genomes | attaches the four clustering levels (`cluster90/80/70/60`) used to colour the neighbourhood drawings |
| `fix_mcr_extent.py` | genomes | 314 of 5,842 mcr rows in `group_variant_genes` carry the contig's extent instead of the gene's - the GenBank source feature taken for the CDS - which draws as a bar across the whole neighbourhood. Rewrites them from `contig_cds`, where the coordinates are right; 260 match, the remaining 54 have no CDS to match and the drawing marks them as unmeasured |
| `load_islands.py` | genomes | loads island calls from the pipeline TSV |
| `dedupe_tncomp_elements.py` | genomes | each contig's TnComp list arrives with every call repeated three times: 6,375,978 entries to 2,123,715. Removes nothing on a clean database. Run `VACUUM` afterwards to release ~550 MB. `mge_elements` is unaffected |
| `build_mmseqs_best_hits.py` | mmseqs_index | two summaries the table view reads instead of aggregating up to 3.9 million raw hits per family, which blocks the process. `mmseqs_best_hits`: one row per family, subfamily and target with the best identity and coverage, the answer when no threshold is set. `mmseqs_hit_frontier`: per family, subfamily and target, the hits that no other hit matches or beats on both identity and coverage; the best identity and coverage among the hits passing any pair of thresholds are found among these, so thresholded requests return what they would from the raw table |

### add_lineage_columns.py

Needs `lineage.tsv`, which `pipeline/jobs/extract_lineage.py` writes off the
GenBank records on the cluster. Only databases built before stage 06 carried
the taxid and the lineage need it; a build that has been through the current
stage 06 already has both columns, and this script is a no-op on it.

It also checks the genus: the deepest real element of a deposited lineage is
compared with `mcrdb_genus`, which `add_taxonomy_columns.py` split off the
organism string by a route that never sees the lineage. The two agree on
29,625 of 29,634 records.


### add_mobility_column.py

MOB-suite's own `predicted_mobility` answered `-` for all 34,926 contigs, so
`mob_predicted_mobility` is NULL throughout. This writes `mcrdb_mobility` from
the two signatures the same report does fill: relaxase and mate-pair formation
means conjugative, a relaxase alone means mobilizable, neither means
non-mobilizable. Stage 25 computes the same column on a fresh build; this is
for databases built before it did.


### add_summary_indexes.py

The landing page, the map, the facets and the neighbourhood browser count over
whole tables. Read from the tables, those counts take between 58 MiB and 1.8 GiB
of cold reads each; on storage with slow random reads that is tens of seconds,
during which the synchronous server answers nothing else. This adds one covering
index per count, so each reads a few MiB instead. The list of contigs behind one
arrangement of a neighbourhood group is served the same way, from three more
indexes, instead of one row lookup per contig. Eight indexes in all.

The indexes change no row and every count returns what it returned before. The
databases carry no planner statistics, so each partial index leads with the
column its own condition fixes; that is what makes the planner choose it over
the older single-column index on the same flag. Idempotent: an index that
exists with another definition is rebuilt.
