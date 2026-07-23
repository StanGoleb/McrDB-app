import Link from "next/link"

type Bundle = {
  title: string
  file: string
  size: string
  desc: string
}

const BUNDLES: Bundle[] = [
  { title: "Protein records", file: "proteins", size: "77 MB", desc: "Curated mcr proteins with metadata: the main table (proteins.sqlite)." },
  { title: "Genomes & gene hits", file: "genomes", size: "5.2 GB", desc: "Assemblies, contigs and per-gene hits (genomes.sqlite)." },
  { title: "MMseqs hits index", file: "mmseqs", size: "2.4 GB", desc: "Precomputed MMseqs2 hits backing the family browser (mmseqs_index.sqlite)." },
]

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  )
}

export default function DownloadPage() {
  return (
    <main className="w-full mx-auto px-4 py-10 max-w-3xl">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Downloads</h1>
        <p className="text-muted-foreground leading-relaxed">
          Whole-database bundles as SQLite files, a CSV of the protein table, and a FASTA of all mcr protein
          sequences for local BLAST or MMseqs2 searches. For a subset,
          filter or select rows on the{" "}
          <Link className="text-primary underline-offset-4 hover:underline" href="/table">table</Link>{" "}
          and use its <span className="font-medium text-foreground">Download CSV</span> action.
        </p>
      </header>

      <section className="mt-8 space-y-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Full database (SQLite)</h2>
        {BUNDLES.map((b) => (
          <div key={b.file} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/20 bg-card p-5">
            <div className="min-w-0">
              <h3 className="text-base font-medium">{b.title}</h3>
              <p className="text-sm text-muted-foreground">{b.desc}</p>
            </div>
            <a
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
              href={`/api/download?file=${b.file}`}
              download
            >
              <DownloadIcon />
              {b.size}
            </a>
          </div>
        ))}
      </section>

      <section className="mt-6 space-y-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Protein table (CSV)</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/20 bg-card p-5">
          <div className="min-w-0">
            <h3 className="text-base font-medium">All proteins as CSV</h3>
            <p className="text-sm text-muted-foreground">Every column of the protein table in one file (~45 MB).</p>
          </div>
          <a
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-secondary px-4 text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/85"
            href="/api/proteins/export"
          >
            <DownloadIcon />
            CSV
          </a>
        </div>
      </section>

      <section className="mt-6 space-y-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Protein sequences (FASTA)</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/20 bg-card p-5">
          <div className="min-w-0">
            <h3 className="text-base font-medium">All mcr proteins as FASTA</h3>
            <p className="text-sm text-muted-foreground">
              29,687 curated sequences, ready for a local BLAST or MMseqs2 search. Headers carry the record id,
              subfamily, organism and source accession.
            </p>
          </div>
          <a
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
            href="/api/download?file=fasta"
            download
          >
            <DownloadIcon />
            18 MB
          </a>
        </div>
        <div className="rounded-lg border bg-muted/30 p-4 text-sm">
          <p className="font-medium">Build a local BLAST database</p>
          <pre className="mt-2 overflow-x-auto rounded bg-background p-3 text-xs"><code>{`makeblastdb -in mcrdb_proteins.fasta -dbtype prot -out mcrdb
blastp -query my_query.faa -db mcrdb -outfmt 6 -evalue 1e-5 -num_threads 4`}</code></pre>
          <p className="mt-2 text-muted-foreground">
            Or search it directly without building a database:{" "}
            <span className="font-mono text-xs">blastp -query my_query.faa -subject mcrdb_proteins.fasta -outfmt 6</span>
          </p>
        </div>
      </section>

      <footer className="mt-10 text-sm text-muted-foreground">
        Bundles are served straight from the dataset. Large files may take a while.
      </footer>
    </main>
  )
}
