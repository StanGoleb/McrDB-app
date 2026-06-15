'use client'

import * as React from "react"

type DocItem = { name: string; description: string }

type TocItem = { id: string; label: string }

export default function DocsPage() {
  const columns: DocItem[] = [
    {
      name: "protein_id",
      description: "Unique internal identifier for a protein record. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "protein_accession",
      description: "Protein accession (used as the join key for MMseqs target hits).",
    },
    {
      name: "query_accession",
      description: "Reference/query accession associated with this record. Lorem ipsum dolor sit amet.",
    },
    {
      name: "nucleotide_accession",
      description: "Nucleotide accession linked to the protein record. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "assembly_accession",
      description: "Assembly accession (when available). Lorem ipsum dolor sit amet.",
    },
    {
      name: "product_name",
      description: "Protein product annotation / name. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "mcr_family",
      description: "Assigned MCR family (e.g. mcr-1).",
    },
    {
      name: "mcr_subfamily",
      description: "Assigned MCR subfamily (e.g. mcr-1.1).",
    },
    {
      name: "closest_family",
      description: "Closest family call from the internal similarity/curation pipeline. Lorem ipsum dolor sit amet.",
    },
    {
      name: "closest_subfamily",
      description: "Closest subfamily call from the internal similarity/curation pipeline. Lorem ipsum dolor sit amet.",
    },
    {
      name: "closest_pident",
      description: "Percent identity against the closest reference (closest_*).",
    },
    {
      name: "closest_qcov",
      description: "Query coverage against the closest reference (closest_*).",
    },
        {
      name: "mcr-*_pident",
      description: "Dynamic MMseqs-derived percent identity column for the selected family/subfamily filter. Lorem ipsum dolor sit amet.",
    },
    {
      name: "mcr-*_qcov",
      description: "Dynamic MMseqs-derived query coverage column for the selected family/subfamily filter. Lorem ipsum dolor sit amet.",
    },
    {
      name: "organism",
      description: "Organism name. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "strain",
      description: "Strain/isolate label. Lorem ipsum dolor sit amet.",
    },
    {
      name: "geo_loc_name",
      description: "Geographic location (as provided by metadata).",
    },
    {
      name: "country",
      description: "Country derived/normalized from geo_loc_name. Lorem ipsum dolor sit amet.",
    },
    {
      name: "lat_lon",
      description: "Latitude/longitude (when available). Lorem ipsum dolor sit amet.",
    },
    {
      name: "collection_date",
      description: "Collection date (when available). Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "isolation_source",
      description: "Isolation source / sample type. Lorem ipsum dolor sit amet.",
    },
    {
      name: "host",
      description: "Host organism (if applicable). Lorem ipsum dolor sit amet.",
    },
    {
      name: "annotated_environment",
      description: "Environment/source category annotated for the record (e.g. derived from isolation source / host metadata).",
    },
    {
      name: "plasmid",
      description: "Plasmid metadata field. Lorem ipsum dolor sit amet.",
    },
    {
      name: "note",
      description: "Free-form notes. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "db_xref",
      description: "Database cross-references. Lorem ipsum dolor sit amet.",
    },
    {
      name: "submitter_seqid",
      description: "Submitter-provided sequence identifier. Lorem ipsum dolor sit amet.",
    },
    {
      name: "mol_type",
      description: "Molecule type. Lorem ipsum dolor sit amet.",
    },
    {
      name: "protein_sequence",
      description: "Protein sequence (display may be truncated in the UI).",
    },
    {
      name: "query_sequence",
      description: "Query/reference sequence (display may be truncated in the UI).",
    },
  ]

  // API details intentionally removed to discourage public programmatic usage.

  const toc: TocItem[] = [
    { id: "overview", label: "Dataset overview" },
    { id: "columns", label: "Column reference" },
  ]

  const [query, setQuery] = React.useState("")
  const normalizedQuery = query.trim().toLowerCase()

  const filteredColumns = React.useMemo(() => {
    if (!normalizedQuery) return columns
    return columns.filter((c) => {
      const hay = `${c.name} ${c.description}`.toLowerCase()
      return hay.includes(normalizedQuery)
    })
  }, [columns, normalizedQuery])

  return (
    <main className="w-full mx-auto px-4 py-10 max-w-6xl scroll-smooth">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-6 h-fit rounded-lg border border-primary/20 bg-card p-4">
          <div className="space-y-3">
            <div>
              <h1 className="text-lg font-semibold">Documentation</h1>
              <p className="text-xs text-muted-foreground">Reference for data & API</p>
            </div>

            <nav className="pt-2">
              <div className="text-xs font-medium text-muted-foreground">On this page</div>
              <ul className="mt-2 space-y-1">
                {toc.map((t) => (
                  <li key={t.id}>
                    <a
                      href={`#${t.id}`}
                      className="block rounded px-2 py-1 text-sm hover:bg-accent transition"
                    >
                      {t.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          <header className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-2xl font-semibold tracking-tight">Docs</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Lorem ipsum dolor sit amet, consectetur adipiscing elit. This page describes the database fields used by the
              protein table and related filters.
            </p>
          </header>

          <section id="overview" className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-base font-medium">Dataset overview</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore
              magna aliqua. Ut enim ad minim veniam.
            </p>
          </section>

          {/* API documentation removed to discourage automated scraping and heavy public usage. */}

          <section id="columns" className="rounded-lg border border-primary/20 bg-card p-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium">Column reference</h2>
              <p className="text-sm text-muted-foreground">Search is applied to this section.</p>
            </div>

            <div className="mt-4 divide-y">
              {filteredColumns.map((c) => (
                <div key={c.name} className="py-3">
                  <div className="flex items-center justify-between gap-4">
                    <code className="text-sm font-mono">{c.name}</code>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{c.description}</p>
                </div>
              ))}
            </div>
          </section>
        </section>
      </div>
    </main>
  )
}
