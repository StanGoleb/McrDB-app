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
sqlite3 /srv/mcrdb/data/genomes.sqlite  "CREATE INDEX IF NOT EXISTS idx_contigs_asm ON contigs(assembly_id);"
sqlite3 /srv/mcrdb/data/proteins.sqlite "CREATE INDEX IF NOT EXISTS idx_protein_accession ON proteins(protein_accession);
  CREATE INDEX IF NOT EXISTS idx_closest_family ON proteins(closest_family);
  CREATE INDEX IF NOT EXISTS idx_closest_subfamily ON proteins(closest_subfamily);
  CREATE INDEX IF NOT EXISTS idx_closest_pident ON proteins(closest_pident);
  CREATE INDEX IF NOT EXISTS idx_closest_qcov ON proteins(closest_qcov);"
sqlite3 /srv/mcrdb/data/mmseqs_index.sqlite "PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE;"
```

## 2. Build & run

```bash
# from the repo on the server (or build elsewhere and push to a registry)
docker compose build
MCRDB_HOST_DATA_DIR=/srv/mcrdb/data docker compose up -d
```

The app listens on `:3000`. Put a reverse proxy (Caddy / Traefik / nginx) in
front for TLS and a domain when going public.

## Notes

- **DB path** is set by `MCRDB_DATA_DIR` (container: `/data`). Locally it
  defaults to `public/data/api`, so `npm run dev` keeps working unchanged.
- **API protection**: `API_KEY_REQUIRED=0` (compose default) serves a public
  read-only API — required for the browser frontend to call its own `/api`
  routes. Set `=1` + `API_KEYS=...` only if you also gate the frontend.
- **Image size**: the SQLite files are excluded via `.dockerignore` and live on
  the volume, so the image stays small (no 8 GB of data baked in).
- **Data updates**: re-run the rsync + index step, then `docker compose restart`
  (the cached read-only connections reopen on the next request).
