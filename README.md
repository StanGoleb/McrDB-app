# MCRDB

A database and browser for **mcr** genes (mobile colistin resistance): curated protein
records, their genomic context, and tools for comparing the genetic neighbourhoods in
which mcr occurs.

This repository holds the web application. The analysis pipeline that builds the
databases runs separately on an HPC cluster and is not part of it.

## What it does

**Protein records.** A curated table of mcr proteins with source metadata (organism,
host, geography, collection date), the depositor's family/subfamily annotation and
MCRDB's own closest-reference call from an MMseqs2 search. Filtering, typed and
structured search (`AND` / `OR` / `NOT`), column selection, CSV export and user-defined
collections.

**Genomes.** Assemblies and contigs carrying mcr, with per-gene hits from AMRFinderPlus
(antibiotic resistance), MetHMM (metal resistance), geNomad (plasmid / chromosome /
virus), MOB-suite (mobility) and transposon detection. Every contig gets an interactive,
to-scale gene map of its mcr neighbourhood.

**Gene neighbourhoods.** The genes flanking each mcr were clustered by *sequence*
(MMseqs2 orthologue clustering), the loci grouped into similarity groups, and each group
is rendered as a to-scale arrangement comparison, so related but non-identical genetic
contexts can be traced from any contig.

**Sequence search.** Paste a protein sequence to align it against the curated set with
MMseqs2, one query at a time.

**Comparative analysis.** Pairwise identity matrices between mcr reference prototypes at
family and subfamily level, contig-length distributions and family co-occurrence.

## Running it

The application is containerised and expects the databases to be mounted read-only.

```bash
cp .env.example .env          # set MCRDB_HOST_DATA_DIR to your data directory
docker compose build
docker compose up -d
```

It listens on port 3000.

### Data

The databases are **not** in this repository (they are several gigabytes). Place the
following in the directory referenced by `MCRDB_HOST_DATA_DIR`:

| File | Contents |
|---|---|
| `proteins.sqlite` | curated mcr protein records |
| `genomes.sqlite` | assemblies, contigs, gene hits, neighbourhood groups |
| `mmseqs_index.sqlite` | precomputed MMseqs2 hits |
| `mcrdb_proteins.fasta` | all mcr protein sequences, for local BLAST or MMseqs2 |
| `clinker_groups/` | precomputed per-group comparison figures (optional) |

All of these are served from the application's Downloads page.

## Notes on the API

`/api/*` is restricted to same-origin requests (see `middleware.ts`): the interface works
normally while the endpoints are not exposed for bulk external use. Bulk access is
intended through the Downloads page, which serves whole-database bundles, a CSV of the
protein table and a FASTA of all sequences.

## Stack

Next.js 16 (App Router) and React 19, Tailwind CSS v4 with shadcn/ui, TanStack Table,
better-sqlite3 for read-only database access, MMseqs2 for sequence search, in a
standalone Docker image.

## License

MIT, see [LICENSE](LICENSE).
