# MCRDB

Web application for browsing **mcr** genes (mobile colistin resistance) and their
genomic context: the protein records, the contigs that carry them, the genes around
each locus and the similarity groups those neighbourhoods fall into. Includes a
protein sequence search against the whole set.

The demo version is avaialble at [https://mcrdb.goleb.dev](https://mcrdb.goleb.dev)

The databases it serves are built separately by the
[McrDB-pipeline](https://github.com/StanGoleb/McrDB-pipeline) and are not in this
repository.

## Running it

### 1. Get the data

The application reads four files, about 7.7 GB in total:

| File | Size | Contents |
|---|---|---|
| `proteins.sqlite` | 78 MB | one record per mcr locus: annotation, closest reference, host, environment, country, date |
| `genomes.sqlite` | 4.8 GB | contigs carrying mcr, surrounding genes, plasmid and replicon typing, mobile elements, islands, neighbourhood groups |
| `mmseqs_index.sqlite` | 2.9 GB | precomputed protein-to-protein hits, used by the protein table |
| `mcrdb_proteins.fasta` | 18 MB | all mcr protein sequences, used by the sequence search |

Download them from the Zenodo record, [doi:10.5281/zenodo.22870199](https://doi.org/10.5281/zenodo.22870199),
which also holds `mcrdb-data.sha256` for verification:

```bash
mkdir -p /srv/mcrdb/data && cd /srv/mcrdb/data
# download the five files from the record into this directory, then
sha256sum -c mcrdb-data.sha256
```

Put all four in one directory. The path to that directory is the only
configuration the application needs.

If you built the databases yourself with the pipeline instead of downloading them,
they still need the indexes and the curation step described in
[DEPLOY.md](DEPLOY.md) before they are served.

### 2. Run with Docker

```bash
git clone https://github.com/StanGoleb/McrDB-app.git && cd McrDB-app
cp .env.example .env            # set MCRDB_HOST_DATA_DIR to the data directory
docker compose build
docker compose up -d
```

Open `http://localhost:3000`. The data directory is mounted read-only into the
container; the image itself holds no data. `docker compose logs -f mcrdb` shows
startup and any missing-file errors.

To put it behind a domain with HTTPS, place a reverse proxy (Caddy, nginx) in
front of port 3000. Resource ceilings for the container are set in
`docker-compose.yml`.

### 3. Run without Docker

Requires Node.js 22 or newer and the `mmseqs` binary on `PATH` (the sequence
search spawns it).

```bash
npm ci
echo 'MCRDB_DATA_DIR=/srv/mcrdb/data' > .env
npm run dev                      # development server on :3000
```

This is for development. For a production server use the Docker image: the
project builds a standalone bundle, which `next start` does not serve.

### 4. Update the data

Replace the files in the data directory and restart the container
(`docker compose restart`). The databases are opened read-only and cached for the
life of the process, so a running server keeps serving the old files until it is
restarted.

## API

`/api/*` answers only requests coming from the application's own pages
(`middleware.ts`). It is not a public API; bulk access is through the Downloads
page and the Zenodo record.

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, TanStack Table, better-sqlite3
(read-only), MMseqs2, packaged as a standalone Docker image.

## License

MIT, see [LICENSE](LICENSE). The licence covers the application code; the data
carry their own licence on Zenodo.
