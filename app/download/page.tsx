import Link from "next/link"
import Citation from "@/app/components/Citation"
import fs from "node:fs"
import path from "node:path"

// The page renders per request so the advertised sizes are read off the files
// being served. Written down, they go stale the moment the data is rebuilt: the
// mmseqs index was advertised as 2.4 GB while the file had grown to 3.05.
export const dynamic = "force-dynamic"

type Bundle = { title: string; file: string; filename: string; desc: string }

const DATA_DIR = process.env.MCRDB_DATA_DIR
  ? path.resolve(process.env.MCRDB_DATA_DIR)
  : path.resolve(process.cwd(), "public", "data", "api")

const BUNDLES: Bundle[] = [
  { title: "Protein records", file: "proteins", filename: "proteins.sqlite", desc: "Curated mcr proteins with metadata: the main table (proteins.sqlite)." },
  { title: "Genomes & gene hits", file: "genomes", filename: "genomes.sqlite", desc: "Assemblies, contigs and per-gene hits (genomes.sqlite)." },
]

// Counted from the file rather than written down, for the same reason as the
// sizes. The file is 18 MB and does not change while the process runs, so the
// count is taken once.
let fastaCountCache: number | null = null

function fastaCount(): number {
  if (fastaCountCache !== null) return fastaCountCache
  try {
    const p = path.join(DATA_DIR, "mcrdb_proteins.fasta")
    let n = 0
    const buf = fs.readFileSync(p)
    for (let i = 0; i < buf.length; i++) {
      if (buf[i] === 0x3e && (i === 0 || buf[i - 1] === 0x0a)) n++
    }
    fastaCountCache = n
    return n
  } catch {
    fastaCountCache = 0
    return 0
  }
}

function fileSize(filename: string): string {
  try {
    const bytes = fs.statSync(path.join(DATA_DIR, filename)).size
    return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`
  } catch {
    return "download"
  }
}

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
          The two databases the site is built on, plus the protein table as CSV and the sequences as FASTA for a
          local BLAST or MMseqs2 search. Intermediate analysis outputs are not distributed here; the pipeline
          repository documents how to regenerate them. For a subset, filter or select rows on the{" "}
          <Link className="text-primary underline-offset-4 hover:underline" href="/table">table</Link>{" "}
          and use its <span className="font-medium text-foreground">Download CSV</span> action, or save a{" "}
          <Link className="text-primary underline-offset-4 hover:underline" href="/table/collections">collection</Link>{" "}
          and export that.
        </p>
      </header>

      <section id="cite" className="mt-8 space-y-2 scroll-mt-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">How to cite</h2>
        <Citation />
      </section>

      <section className="mt-6 space-y-4">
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
              {fileSize(b.filename)}
            </a>
          </div>
        ))}
      </section>

      <section className="mt-6 space-y-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Protein table (CSV)</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/20 bg-card p-5">
          <div className="min-w-0">
            <h3 className="text-base font-medium">All proteins as CSV</h3>
            <p className="text-sm text-muted-foreground">Every column of the protein table in one file (about 47 MB).</p>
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
              {fastaCount().toLocaleString("en-US")} curated sequences, ready for a local BLAST or MMseqs2 search. Headers carry the record id,
              subfamily, organism and source accession.
            </p>
          </div>
          <a
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
            href="/api/download?file=fasta"
            download
          >
            <DownloadIcon />
            {fileSize("mcrdb_proteins.fasta")}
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
