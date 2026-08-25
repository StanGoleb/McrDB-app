# MCRDB data-model refactor plan

Status: **planning / curation done, pipeline implementation pending.** All decisions below are agreed with the maintainer (2026-06-15). The heavy changes happen in the **pipeline** (`~/serwer_HPC2/jobs/build_*.py`), because patching the SQLite directly would be undone by every data refresh.

## 1. Problems found (with numbers, from proteins.sqlite, 35,519 rows)

1. **`protein_accession` is not a key.** It is an IPG (Identical Protein Group) accession: one value repeats up to 4,432× and there are only 1,454 distinct `query_accession`. Linking proteins↔genomes by accession is wrong. `protein_id` is unique (35,519/35,519) and `genomes.hits.protein_key == proteins.protein_id` — so we link by our unique id.
2. **Duplicates (~16%+).** Same physical gene ingested from several DB representations: RefSeq genomic (`NZ_`/`NC_`), GenBank/INSDC (`ATM*`/`KY*`…), RefSeqGene (`NG_`). Example strain `347-43491A`/mcr-1.11 = 3 identical 542-aa rows. ≥5,809 redundant rows; 5,436 groups mix RefSeq+INSDC. Clones (different isolates, same sequence) are NOT duplicates and are kept.
3. **Dirty metadata.** `host`: 407 raw variants, 37% empty, many case/spelling/typo variants ("Homo sapiens" + "Hono sapiens", "Homosapines"…). `collection_date`: mixed formats (`2016`, `2016-09`, `2016-01-01`, `06-Sep-2016`, `Apr-2013`, ranges `2018/2019`).

## 2. Decisions (locked)

- **Stable serial id `MCRDB-…`** minted via a PERSISTED registry (identity→serial) so ids survive every refresh — never regenerate per build. Keep the UUID internally as `mcrdb_uuid`.
- **Dedup** to one canonical record per physical locus; **canonical = RefSeq genomic preferred (`NZ_`/`NC_` + `WP_`) over INSDC** (the "less certain" INSDC duplicate is dropped but kept as a cross-ref). Prefer the surviving row tied to a real contig present in `genomes.sqlite` (preserve protein↔genome link; repoint `hits.protein_key`). `NG_` (RefSeqGene, only 113 rows, 112 redundant) collapses as a cross-ref. Identity key = identical `protein_sequence` + same nucleotide locus (strip `NZ_` prefix + version), BioSample as tiebreaker. **Same sequence + different isolate/sample = separate records.**
- **Normalization** adds clean columns, keeps raw:
  - host → `mcrdb_host_group` / `mcrdb_host_scientific` / `mcrdb_host_common` via `curation/host_normalization.csv` (407→260 consistent commons, 10 groups; 100% coverage).
  - collection_date → `mcrdb_collection_date_iso` / `mcrdb_collection_year` / `mcrdb_collection_date_precision` via `curation/normalize_dates.py` (99.9% of distinct values resolved; 98.6% of dated rows get a year).
  - The existing hand-annotated environment column becomes `mcrdb_environment` (do NOT recreate — it is already the curated host CATEGORY).

## 3. Column provenance scheme

Every column is prefixed by provenance:

| prefix | meaning |
|---|---|
| `src_` | raw, exactly as submitted to NCBI/INSDC |
| `mcrdb_` | produced by us (identity, mcr classification, normalizations, cross-refs) |
| `<tool>_` | annotation-tool output: `amr_` (AMRFinderPlus), `genomad_`, `metgene_` (MetGeneDB), `methmm_` (MetHMM), `mob_` (MOBsuite), `mge_`, `tncomp_` (TnComp) |

### proteins table — full rename map

| current | new |
|---|---|
| protein_id | mcrdb_uuid (internal) |
| *(new serial)* | **mcrdb_id** |
| protein_accession | src_protein_accession |
| nucleotide_accession | src_nucleotide_accession |
| assembly_accession | src_assembly_accession |
| product_name | src_product_name |
| organism | src_organism |
| strain | src_strain |
| geo_loc_name | src_geo_loc_name |
| country | src_country |
| lat_lon | src_lat_lon |
| collection_date | src_collection_date |
| isolation_source | src_isolation_source |
| host | src_host |
| plasmid | src_plasmid |
| note | src_note |
| db_xref | src_db_xref |
| submitter_seqid | src_submitter_seqid |
| mol_type | src_mol_type |
| protein_sequence | src_protein_sequence |
| query_accession | mcrdb_query_accession |
| query_sequence | mcrdb_query_sequence |
| mcr_family | mcrdb_mcr_family |
| mcr_subfamily | mcrdb_mcr_subfamily |
| closest_family | mcrdb_closest_family |
| closest_subfamily | mcrdb_closest_subfamily |
| closest_pident | mcrdb_closest_pident |
| closest_qcov | mcrdb_closest_qcov |
| pident | mcrdb_pident |
| qcov | mcrdb_qcov |
| annotated_environment | mcrdb_environment |
| genomad_chromosome_score | genomad_chromosome_score *(keep)* |
| genomad_plasmid_score | genomad_plasmid_score *(keep)* |
| genomad_virus_score | genomad_virus_score *(keep)* |
| genomad_classification | genomad_classification *(keep)* |
| *(new)* | mcrdb_host_group, mcrdb_host_scientific, mcrdb_host_common |
| *(new)* | mcrdb_collection_date_iso, mcrdb_collection_year, mcrdb_collection_date_precision |
| *(new, dedup cross-refs)* | mcrdb_source_protein_accessions, mcrdb_source_nucleotide_accessions, mcrdb_source_dbs |

### genomes (hits/contigs/assemblies)
Same rules. Tool prefixes already exist (`amr_`/`metgene_`/`methmm_`/`genomad_`/`mob_`/`mge_`/`tncomp_`). Add: `src_protein_accession`, `src_nucleotide_accession` (`nuc_core`), `src_assembly_accession`; `mcrdb_id` link (was `protein_key`), `mcrdb_mcr_family`/`mcrdb_mcr_subfamily`/`mcrdb_closest_*`, `mcrdb_gene_label`. Structural columns (hit_uid, contig_id, gene_idx, is_mcr/is_arg/is_mrg, dist_*, n_other_*) stay as MCRDB-derived → `mcrdb_` where not obviously structural.

## 4. UI follow-on (after data is regenerated)
- **Link by `mcrdb_id`** everywhere (proteins↔genomes); show accession(s) + cross-refs as labels, never as the key.
- **One table, grouped — not split.** Grouped column headers + grouped column-selector with sections by provenance: *Identity & classification (MCRDB) · Sample metadata (NCBI source) · Normalized (MCRDB) · Annotations (tools) · Sequences*. Detail pages render the same sections.
- **Search:** SQLite FTS5 over `mcrdb_host_common`/`src_organism`/`src_strain`/`src_product_name`/`src_country` + faceted filters on `mcrdb_host_group`, `mcrdb_environment`, `mcrdb_collection_year`, family/subfamily.

## 5. Implementation order (pipeline)
1. `jobs/build_protein_database.py`: dedup + canonical selection + cross-ref columns; apply `host_normalization.csv` and `normalize_dates.py`; mint `mcrdb_id` via registry; emit prefixed columns.
2. `jobs/build_genome_database.py`: consume the deduped proteins; repoint `protein_key`→`mcrdb_id`; prefix columns.
3. `jobs/build_sqlite_db.py`: carry prefixed schema + indexes.
4. App: rename references, grouped UI, FTS — once the new DBs land.

## 6. Curation artifacts (in this repo, `curation/`)
- `host_normalization.csv` — host_raw → host_group/host_scientific/host_common (reviewed).
- `normalize_dates.py` — tested collection_date → ISO/year/precision parser.
