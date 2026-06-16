'use client'

import * as React from "react"

type DocItem = { name: string; description: string }

type TocItem = { id: string; label: string }

export default function DocsPage() {
  const columns: DocItem[] = [
    {
      name: "mcrdb_id",
      description: "Unique internal identifier for a protein record. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "src_protein_accession",
      description: "Protein accession (used as the join key for MMseqs target hits).",
    },
    {
      name: "mcrdb_query_accession",
      description: "Reference/query accession associated with this record. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_nucleotide_accession",
      description: "Nucleotide accession linked to the protein record. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "src_assembly_accession",
      description: "Assembly accession (when available). Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_product_name",
      description: "Protein product annotation / name. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "src_mcr_family",
      description: "MCR family (e.g. mcr-1) parsed from the NCBI product_name header of the source record. This reflects the depositor's annotation, not our own analysis.",
    },
    {
      name: "src_mcr_subfamily",
      description: "MCR subfamily (e.g. mcr-1.1) parsed from the NCBI product_name header of the source record. Depositor's annotation, not our own analysis.",
    },
    {
      name: "mcrdb_closest_family",
      description: "Closest MCR family determined by our MMseqs alignment against the reference set. This is MCRDB's own call.",
    },
    {
      name: "mcrdb_closest_subfamily",
      description: "Closest MCR subfamily determined by our MMseqs alignment against the reference set. This is MCRDB's own call.",
    },
    {
      name: "mcrdb_closest_pident",
      description: "Percent identity against the closest reference (closest_*).",
    },
    {
      name: "mcrdb_closest_qcov",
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
      name: "src_organism",
      description: "Organism name. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "src_strain",
      description: "Strain/isolate label. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_geo_loc_name",
      description: "Geographic location (as provided by metadata).",
    },
    {
      name: "src_country",
      description: "Country derived/normalized from geo_loc_name. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_lat_lon",
      description: "Latitude/longitude (when available). Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_collection_date",
      description: "Collection date (when available). Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "src_isolation_source",
      description: "Isolation source / sample type. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_host",
      description: "Host organism (if applicable). Lorem ipsum dolor sit amet.",
    },
    {
      name: "mcrdb_environment",
      description: "Environment/source category annotated for the record (e.g. derived from isolation source / host metadata).",
    },
    {
      name: "src_plasmid",
      description: "Plasmid metadata field. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_note",
      description: "Free-form notes. Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    },
    {
      name: "src_db_xref",
      description: "Database cross-references. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_submitter_seqid",
      description: "Submitter-provided sequence identifier. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_mol_type",
      description: "Molecule type. Lorem ipsum dolor sit amet.",
    },
    {
      name: "src_protein_sequence",
      description: "Protein sequence (display may be truncated in the UI).",
    },
    {
      name: "mcrdb_query_sequence",
      description: "Query/reference sequence (display may be truncated in the UI).",
    },
  ]

  // API details intentionally removed to discourage public programmatic usage.

  const toc: TocItem[] = [
    { id: "overview", label: "Dataset overview" },
    { id: "filters", label: "Filters & search" },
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

          <section id="filters" className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-base font-medium">Filters &amp; search</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              The proteins table can be narrowed with the filter panel and the search box. All
              active filters combine with logical AND, and sorting and pagination apply across the
              whole filtered result set (not just the current page).
            </p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground leading-relaxed list-disc pl-5">
              <li>
                <span className="font-medium text-foreground">Family / Subfamily</span> - restrict to one or
                more mcr families (e.g. <span className="font-mono">mcr-1</span>) or subfamilies
                (<span className="font-mono">mcr-1.1</span>). With <span className="font-medium text-foreground">Show
                only annotated</span> on, this matches the depositor's annotation parsed from the source header
                (<span className="font-mono">src_mcr_*</span>);
                with it off, records are also matched on their closest homolog
                (<span className="font-mono">mcrdb_closest_*</span>) and you can additionally require a minimum
                identity / query-coverage to the closest reference (the similarity sliders).
              </li>
              <li>
                <span className="font-medium text-foreground">Host group</span> - coarse biological category
                (Human, Mammal, Bird, Fish, Invertebrate, Plant, Environment, …) derived from the normalized host.
              </li>
              <li>
                <span className="font-medium text-foreground">Host</span> - the normalized species-level host
                (e.g. <span className="font-mono">pig</span>, <span className="font-mono">chicken</span>), cleaned
                from the raw NCBI value so spelling/case variants collapse to one entry.
              </li>
              <li>
                <span className="font-medium text-foreground">Environment</span> - the hand-curated sample
                category (Clinical / human, Animals, Food / food chain, Wastewater, …).
              </li>
              <li>
                <span className="font-medium text-foreground">Collection year</span> - keep records whose parsed
                collection year falls within the given range.
              </li>
              <li>
                <span className="font-medium text-foreground">Search</span> - full-text search over organism,
                strain, host, product name, country and subfamily. Terms are matched as prefixes and combined with
                AND (e.g. <span className="font-mono">coli Peru</span> finds <em>E. coli</em> records from Peru).
                Results populate the table; clear the box to return to the full listing.
              </li>
            </ul>
          </section>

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
