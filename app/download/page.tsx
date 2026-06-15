import Link from "next/link"

export default function DownloadPage() {
  return (
    <main className="w-full mx-auto px-4 py-10 max-w-3xl">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Downloads</h1>
        <p className="text-muted-foreground leading-relaxed">
          Lorem ipsum dolor sit amet, consectetur adipiscing elit. Download the current dataset used by the table
          view. For reproducibility, it is recommended to keep the protein records database together with the
          MMseqs hits index.
        </p>
      </header>

      <section className="mt-8 grid gap-4">
        <div className="rounded-lg border border-primary/20 bg-card p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-medium">Protein records (SQLite)</h2>
            <p className="text-sm text-muted-foreground">Complete table backing store: <code className="font-mono">proteins.sqlite</code></p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 transition-colors"
              href="/data/api/proteins.sqlite"
              download
            >
              Download proteins.sqlite
            </a>
            <span className="text-xs text-muted-foreground">File: <code className="font-mono">public/data/api/proteins.sqlite</code></span>
          </div>
        </div>

        <div className="rounded-lg border border-primary/20 bg-card p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-medium">MMseqs hits index (SQLite)</h2>
            <p className="text-sm text-muted-foreground">Index backing filtered hits: <code className="font-mono">mmseqs_index.sqlite</code></p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 transition-colors"
              href="/data/api/mmseqs_index.sqlite"
              download
            >
              Download mmseqs_index.sqlite
            </a>
            <span className="text-xs text-muted-foreground">File: <code className="font-mono">public/data/api/mmseqs_index.sqlite</code></span>
          </div>
        </div>

        <div className="rounded-lg border border-primary/20 bg-card p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-medium">Whole table export (CSV)</h2>
            <p className="text-sm text-muted-foreground">
              CSV export is available for authorized users. If you need a bulk export, please contact the site administrator to request access.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              className="inline-flex h-9 items-center justify-center rounded-md bg-secondary px-4 text-sm font-medium text-secondary-foreground hover:bg-secondary/85 transition-colors"
              href="/api/proteins/export"
            >
              Download full table (CSV)
            </a>
            <span className="text-xs text-muted-foreground">CSV export is available for authorized users.</span>
          </div>
        </div>
      </section>

      <footer className="mt-10 text-sm text-muted-foreground">
        <p>
          For large or automated data requests, please contact the site administrator.
          {" "}
          <Link className="underline underline-offset-4 hover:text-foreground" href="/table">
            Open the table
          </Link>
          .
        </p>
      </footer>
    </main>
  )
}
