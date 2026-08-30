# Deployment (Docker)

The app is a single Next.js service (frontend + API routes) reading three
read-only SQLite databases. Databases are **not** part of the image — they are
mounted as a read-only volume.

## Architecture

```
HPC pipeline (SERWER_HPC2/jobs)  ──rsync──▶  /srv/mcrdb/data on the server
                                                      │ (read-only bind mount)
                                                      ▼
                                   Docker container (mcrdb, Next.js)  ◀── users :3000
```

Run Docker inside a **Proxmox KVM VM** (recommended). Proxmox VE does not run
Docker/OCI containers natively — it manages LXC and KVM only. Docker-in-LXC
works but is unofficial and fragile with storage drivers; prefer a VM.

## 1. Ship the databases to the server

The pipeline produces (on the HPC host, under `data/results/`):
`extracted_metadata/proteins_v2.sqlite`, `genomes/genomes_v4.sqlite`,
`extracted_metadata/mmseqs_index.sqlite`.

Copy them to the server, renamed to the names the app expects:

```bash
mkdir -p /srv/mcrdb/data
rsync -avP hpc2:/nfs/users/sgol/mgr/data/results/extracted_metadata/proteins_v2.sqlite   /srv/mcrdb/data/proteins.sqlite
rsync -avP hpc2:/nfs/users/sgol/mgr/data/results/genomes/genomes_v4.sqlite               /srv/mcrdb/data/genomes.sqlite
rsync -avP hpc2:/nfs/users/sgol/mgr/data/results/extracted_metadata/mmseqs_index.sqlite  /srv/mcrdb/data/mmseqs_index.sqlite
```

Then (re)apply the indexes the build step does not create and normalise the
mmseqs WAL (one-off after each data refresh):

```bash
sqlite3 /srv/mcrdb/data/genomes.sqlite  "CREATE INDEX IF NOT EXISTS idx_contigs_asm ON contigs(assembly_id);
  CREATE INDEX IF NOT EXISTS idx_hits_nuc_mcr ON hits(nuc_core, is_mcr);
  CREATE INDEX IF NOT EXISTS idx_cv_group_variant ON contig_variant(group_id, variant_idx);
  CREATE INDEX IF NOT EXISTS idx_gvg_group_variant ON group_variant_genes(group_id, variant_idx);"
sqlite3 /srv/mcrdb/data/proteins.sqlite "CREATE INDEX IF NOT EXISTS idx_proteins_genus ON proteins(mcrdb_genus);
  CREATE INDEX IF NOT EXISTS idx_proteins_species ON proteins(mcrdb_species);"
sqlite3 /srv/mcrdb/data/proteins.sqlite "CREATE INDEX IF NOT EXISTS idx_mcrdb_id ON proteins(mcrdb_id);
  CREATE INDEX IF NOT EXISTS idx_src_protein_accession ON proteins(src_protein_accession);
  CREATE INDEX IF NOT EXISTS idx_src_mcr_family ON proteins(src_mcr_family);
  CREATE INDEX IF NOT EXISTS idx_src_mcr_subfamily ON proteins(src_mcr_subfamily);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_closest_family ON proteins(mcrdb_closest_family);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_closest_subfamily ON proteins(mcrdb_closest_subfamily);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_closest_pident ON proteins(mcrdb_closest_pident);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_closest_qcov ON proteins(mcrdb_closest_qcov);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_host_group ON proteins(mcrdb_host_group);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_host_common ON proteins(mcrdb_host_common);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_environment ON proteins(mcrdb_environment);
  CREATE INDEX IF NOT EXISTS idx_mcrdb_collection_year ON proteins(mcrdb_collection_year);
  CREATE INDEX IF NOT EXISTS idx_src_country ON proteins(src_country);"
sqlite3 /srv/mcrdb/data/genomes.sqlite "CREATE INDEX IF NOT EXISTS idx_contigs_nuc ON contigs(nuc_core);
  CREATE INDEX IF NOT EXISTS idx_contigs_has_mcr ON contigs(has_mcr);"
sqlite3 /srv/mcrdb/data/mmseqs_index.sqlite "PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;"
```

The index on `contigs(nuc_core)` is not optional either. The location and
replicon filters test the protein's contig with a correlated subquery, so without
it any combination of one of those two with any other filter rescans all 3.34
million contigs for every candidate row: measured as not completing within ten
minutes for `family=mcr-1&location=plasmid`, and pinning the process so that
every other request on the server waits with it. With the index the same request
answers in 0.08 seconds.

The index on `hits(nuc_core, is_mcr)` is not optional. Without it SQLite joins
the hit table through the class-flag index, and a neighbourhood variant page
scans every mcr row once per contig in the group: measured at 82 seconds for the
largest group, against 0.02 seconds with the index in place.

## 1b. Run the curation step

The databases as they leave the pipeline are not what the application serves. The
scripts in `curation/` complete the mcr loci the annotation join missed, rebuild
the CDS table so it covers every contig with a located mcr gene, load the island
calls and the neighbourhood grouping, and derive the genus and species columns
the bacterium filters query. Skipping this leaves the application working but
quietly incomplete: fewer contigs on the genome view, stale neighbourhood groups,
no island bands, and two filters that return nothing.

Order matters. `curation/README.md` has the full sequence and says which script
depends on which; the short version is that `complete_mcr_loci.py` runs before
`rebuild_contig_cds.py` and `load_neighbourhood_groups.py`, because those two
place their window on an mcr gene that has coordinates.

`mark_refseq_twins.py` belongs here too, and the genome listing depends on it:
without it every assembly that NCBI keeps under both a GenBank and a RefSeq
accession appears twice, and the contig counts are inflated by the same double
bookkeeping the protein deduplication removes at stage 04. `clamp_coverage.py`
caps the handful of reported coverages that come back just above 100 percent.

`dedupe_tncomp_elements.py` also belongs here. The TnComp results arrive with
every call repeated three times, so without it the genome view reports three
times as many transposons per contig as were found.

`build_mmseqs_best_hits.py` belongs to the same step and runs against
`mmseqs_index.sqlite`. It summarises the nine million raw hits into one best hit
per family, subfamily and target, which is what the table reads when the
closest-homolog columns are shown. Without it the application still works and
says so in the log, but each of those requests aggregates the raw table for over
a second, and because SQLite runs synchronously that second is a second in which
the server answers nothing else.

## 2. Build & run

```bash
# from the repo on the server (or build elsewhere and push to a registry)
docker compose build
MCRDB_HOST_DATA_DIR=/srv/mcrdb/data docker compose up -d
```

The app listens on `:3000`. Put a reverse proxy (Caddy / Traefik / nginx) in
front for TLS and a domain when going public.

## Notes

- **DB path** is set by `MCRDB_DATA_DIR` (container: `/data`). Without it the
  app falls back to `public/data/api`, which is empty in the repo — for local
  `npm run dev` set `MCRDB_DATA_DIR=/path/to/data` in `.env` (see
  `.env.example`).
- **API protection**: `middleware.ts` restricts `/api/*` to same-origin browser
  requests (the frontend calling its own API). `API_GUARD=0` disables the guard
  entirely (local debugging only). `API_KEYS=key1,key2` lets trusted scripts
  bypass it with an `x-api-key` header.
- **Image size**: the SQLite files are excluded via `.dockerignore` and live on
  the volume, so the image stays small (no 8 GB of data baked in).
- **Data updates**: re-run the rsync + index step, then `docker compose restart`
  (the cached read-only connections reopen on the next request).
