'use client'

import * as React from "react"

type DocItem = { name: string; description: string }

type TocItem = { id: string; label: string }

export default function DocsPage() {
  const columns: DocItem[] = [
    { name: "mcrdb_id", description: "Stable internal identifier for a protein record; used as the row key and in the record URL." },
    { name: "mcrdb_uuid", description: "Internal UUID for the record (provenance / deduplication bookkeeping)." },
    { name: "src_protein_accession", description: "Protein accession from the source record (join key for MMseqs target hits). Links out to NCBI." },
    { name: "mcrdb_query_accession", description: "Reference/query accession this record was aligned against to make the closest-homolog call." },
    { name: "src_nucleotide_accession", description: "Nucleotide accession the protein was derived from." },
    { name: "src_assembly_accession", description: "NCBI assembly accession (when available); links to the genome view." },
    { name: "src_product_name", description: "Protein product / annotation string from the source record." },
    { name: "src_mcr_family", description: "MCR family (e.g. mcr-1) parsed from the NCBI product_name header. Depositor's annotation, not our own analysis." },
    { name: "src_mcr_subfamily", description: "MCR subfamily (e.g. mcr-1.1) parsed from the NCBI product_name header. Depositor's annotation, not our own analysis." },
    { name: "mcrdb_closest_family", description: "Closest MCR family determined by our MMseqs alignment against the reference set. MCRDB's own call." },
    { name: "mcrdb_closest_subfamily", description: "Closest MCR subfamily determined by our MMseqs alignment against the reference set. MCRDB's own call." },
    { name: "mcrdb_closest_pident", description: "Percent identity to the closest reference sequence." },
    { name: "mcrdb_closest_qcov", description: "Query coverage against the closest reference sequence." },
    { name: "mcrdb_pident", description: "Percent identity of this record against its query/reference accession (mcrdb_query_accession)." },
    { name: "mcrdb_qcov", description: "Query coverage of this record against its query/reference accession." },
    { name: "mcrdb_other_arg_contig", description: "How many other antibiotic-resistance genes (AMRFinderPlus) sit on the same contig as this mcr. Annotation hits, so a gene present in several copies is counted several times. Blank for 8.5% of records, either because the record has no linked assembly (5.6%) or because its contig was not carried into the genome database." },
    { name: "mcrdb_other_mrg_contig", description: "How many other metal-resistance genes (MetHMM, E-value at most 1e-5) hit the same contig, counted the same way. A profile matching several regions contributes several hits. Blank under the same conditions." },
    { name: "mcrdb_other_arg_assembly", description: "As mcrdb_other_arg_contig, counted across the whole assembly rather than a single contig." },
    { name: "mcrdb_other_mrg_assembly", description: "As mcrdb_other_mrg_contig, counted across the whole assembly rather than a single contig." },
    { name: "mcr-*_pident", description: "Dynamic MMseqs-derived percent identity for the selected family/subfamily filter (appears only when similarity filtering is on)." },
    { name: "mcr-*_qcov", description: "Dynamic MMseqs-derived query coverage for the selected family/subfamily filter (appears only when similarity filtering is on)." },
    { name: "src_organism", description: "Source organism name." },
    { name: "src_strain", description: "Strain / isolate label." },
    { name: "src_geo_loc_name", description: "Geographic location as provided by the source metadata." },
    { name: "src_country", description: "Country, normalized from the geographic location field." },
    { name: "src_lat_lon", description: "Latitude / longitude, when provided." },
    { name: "src_collection_date", description: "Sample collection date, when provided." },
    { name: "src_isolation_source", description: "Isolation source / sample type." },
    { name: "src_host", description: "Host organism exactly as the depositor wrote it, when there is one." },
    { name: "mcrdb_host_common", description: "The same host under one common name: 407 raw strings map to 260, so pig, swine, Sus scrofa and Sus scrofa domesticus all read as pig. A reviewed lookup on the exact raw string, never a guess — a string not in the table leaves this empty rather than being assigned a best match." },
    { name: "mcrdb_host_scientific", description: "The binomial for that same host, from the same lookup." },
    { name: "mcrdb_annotation_status", description: "How completely the source annotated the record: named (family and subfamily given), family (family only), unnamed (called mcr but no family named), candidate (not called mcr; found by the reference search). Derived, not stored." },
    { name: "mcrdb_annotation_label", description: "The gene name to print, built from the source annotation alone. A question mark marks the level the source did not give: mcr-1.1 fully named, mcr-1.? family known and subfamily unresolved, mcr-? called mcr with no family, mcr? never called mcr. Our own call travels separately in mcrdb_closest_subfamily." },
    { name: "mcrdb_genus", description: "Genus of the bacterium carrying the gene, curated from the source organism name so strain labels and spelling variants collapse. 56 genera; drives the bacterial genus filter. Empty on the 53 records whose organism names no genus: a vector, a metagenome, an uncultured bacterium, or a taxon above the rank of genus." },
    { name: "mcrdb_species", description: "Species of the bacterium carrying the gene, curated the same way. 208 species, against 1,055 distinct raw organism strings, most of the difference being strain designations." },
    { name: "mcrdb_environment", description: "Hand-curated sample category (e.g. Clinical / human, Animals, Food / food chain, Surface water)." },
    { name: "mcrdb_collection_year", description: "Collection year parsed from the collection date, used by the year-range filter." },
    { name: "mcrdb_collection_date_iso", description: "Collection date normalized to ISO format, when parseable." },
    { name: "mcrdb_collection_date_precision", description: "Precision of the parsed collection date (year / month / day)." },
    { name: "src_plasmid", description: "Plasmid name / metadata, when provided." },
    { name: "src_note", description: "Free-text notes from the source record." },
    { name: "src_db_xref", description: "External database cross-references." },
    { name: "src_submitter_seqid", description: "Submitter-provided sequence identifier." },
    { name: "src_mol_type", description: "Molecule type (e.g. genomic DNA)." },
    { name: "mcrdb_source_protein_accessions", description: "All source protein accessions collapsed into this record (IPG deduplication)." },
    { name: "mcrdb_source_nucleotide_accessions", description: "All source nucleotide accessions collapsed into this record." },
    { name: "mcrdb_source_dbs", description: "Source databases the record was drawn from (e.g. RefSeq / GenBank)." },
    { name: "src_protein_sequence", description: "Protein amino-acid sequence (display truncated in the UI)." },
    { name: "mcrdb_query_sequence", description: "Query / reference sequence used for the alignment (display truncated in the UI)." },
  ]

  const toc: TocItem[] = [
    { id: "overview", label: "Dataset overview" },
    { id: "filters", label: "Filters & search" },
    { id: "columns", label: "Column reference" },
    { id: "sequence-search", label: "Sequence search" },
    { id: "neighbourhoods", label: "Gene neighbourhoods" },
  ]

  const [query, setQuery] = React.useState("")
  const normalizedQuery = query.trim().toLowerCase()

  const filteredColumns = React.useMemo(() => {
    if (!normalizedQuery) return columns
    return columns.filter((c) => `${c.name} ${c.description}`.toLowerCase().includes(normalizedQuery))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedQuery])

  return (
    <main className="w-full mx-auto px-4 py-10 max-w-6xl scroll-smooth">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-6 h-fit rounded-lg border border-primary/20 bg-card p-4">
          <div className="space-y-3">
            <div>
              <h1 className="text-lg font-semibold">Documentation</h1>
              <p className="text-xs text-muted-foreground">Reference for the dataset fields</p>
            </div>

            <nav className="pt-2">
              <div className="text-xs font-medium text-muted-foreground">On this page</div>
              <ul className="mt-2 space-y-1">
                {toc.map((t) => (
                  <li key={t.id}>
                    <a href={`#${t.id}`} className="block rounded px-2 py-1 text-sm hover:bg-accent transition">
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
              Reference for the MCRDB protein table: dataset composition, filtering and search, and field definitions.
            </p>
          </header>

          <section id="overview" className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-base font-medium">Dataset overview</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              MCRDB collects curated <span className="font-medium text-foreground">mcr</span> (mobile colistin
              resistance) protein records from NCBI together with their source metadata and genomic context. Each
              protein carries two parallel classifications: the depositor's own annotation parsed from the record
              header (<span className="font-mono">src_mcr_*</span>) and MCRDB's closest-homolog call from an MMseqs2
              alignment against a reference set (<span className="font-mono">mcrdb_closest_*</span>). The genomes view
              adds, per contig, the neighbouring gene hits (mcr, AMR and metal-resistance) and mobility predictions
              (geNomad, MOBsuite, MGE and transposon calls).
            </p>
          </section>

          <section id="filters" className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-base font-medium">Filters &amp; search</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              The protein table may be restricted using the filter panel, the search, or both. Multiple criteria are
              combined conjunctively (logical AND).
            </p>

            <h3 className="mt-4 text-sm font-medium text-foreground">Filter panel</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground leading-relaxed list-disc pl-5">
              <li>
                <span className="font-medium text-foreground">Family / Subfamily.</span> Restricts records to one or
                more selected mcr families (e.g. <span className="font-mono">mcr-1</span>) or subfamilies
                (e.g. <span className="font-mono">mcr-1.1</span>).
              </li>
              <li>
                <span className="font-medium text-foreground">Host group / Host.</span> Restricts by host.
                <em> Host group</em> is a coarse category (Human, Mammal, Bird, Fish, Invertebrate, Plant, Environment);
                <em> Host</em> is the normalized species-level host.
              </li>
              <li>
                <span className="font-medium text-foreground">Environment.</span> Restricts by curated sample category
                (e.g. Clinical / human, Animals, Food / food chain, Surface water).
              </li>
              <li>
                <span className="font-medium text-foreground">Collection year.</span> Restricts to records whose
                collection year falls within the specified range.
              </li>
            </ul>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              <span className="font-medium text-foreground">Show only annotated</span>, enabled by default, filters on
              the mcr family and subfamily exactly as recorded in the source NCBI entry
              (<span className="font-mono">src_mcr_*</span>). When disabled, records are additionally matched to their
              closest known mcr reference by sequence similarity (<span className="font-mono">mcrdb_closest_*</span>),
              with optional minimum percent identity and query coverage applied through the similarity sliders.
            </p>

            <h3 className="mt-4 text-sm font-medium text-foreground">Search</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              The search, opened with the <span className="font-medium text-foreground">Search</span> control above the
              table, accepts either a typed query or a structured builder. Typed terms are matched against all indexed
              text fields and combined conjunctively. A term may be restricted to a single field with
              <span className="font-mono"> field:value</span> or <span className="font-mono">[Field] value</span>.
              Supported fields are <span className="font-mono">organism, strain, host, environment, country,
              family, subfamily, product, accession</span> and <span className="font-mono">year</span>. Terms may be
              joined with <span className="font-mono">AND</span>, <span className="font-mono">OR</span> and
              <span className="font-mono"> NOT</span>.
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground leading-relaxed list-disc pl-5">
              <li><span className="font-mono">coli Peru</span> returns records matching both terms across any field.</li>
              <li><span className="font-mono">organism:klebsiella host:chicken</span> returns Klebsiella records whose host is chicken.</li>
              <li><span className="font-mono">[Country] China AND [MCR family] mcr-1</span> returns mcr-1 records from China.</li>
              <li><span className="font-mono">host:pig AND NOT country:China</span> returns records whose host is pig, excluding those from China.</li>
            </ul>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              The <span className="font-medium text-foreground">Advanced</span> builder within the search expresses the
              same query without syntax: each row specifies a field, an operator (<span className="font-mono">contains</span>
              or <span className="font-mono">is</span> for text fields; <span className="font-mono">between</span> or
              <span className="font-mono"> is</span> for collection year), an optional <span className="font-mono">NOT</span>,
              and a value; rows are combined with <span className="font-mono">AND</span> or <span className="font-mono">OR</span>.
            </p>
          </section>

          <section id="columns" className="rounded-lg border border-primary/20 bg-card p-5">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium">Column reference</h2>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter columns…"
                className="mt-2 h-8 w-full max-w-xs rounded border bg-background px-2 text-sm"
              />
            </div>

            <div className="mt-4 divide-y">
              {filteredColumns.map((c) => (
                <div key={c.name} className="py-3">
                  <code className="text-sm font-mono">{c.name}</code>
                  <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{c.description}</p>
                </div>
              ))}
              {filteredColumns.length === 0 && (
                <p className="py-3 text-sm text-muted-foreground">No columns match “{query}”.</p>
              )}
            </div>
          </section>

          <section id="sequence-search" className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-base font-medium">Sequence search</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              The <span className="font-medium text-foreground">Sequence search</span> page aligns a pasted protein
              sequence against the curated mcr proteins with MMseqs2. A single query is accepted at a time, as raw
              amino acids or in FASTA format; a leading FASTA header is ignored. The query must be between 10 and 5000
              residues.
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Results list the closest records with percent identity, query and target coverage, E-value and bit score,
              ordered by bit score. Each hit links to its record. The search is intended for interactive, one-at-a-time
              use rather than programmatic screening.
            </p>
          </section>

          <section id="neighbourhoods" className="rounded-lg border border-primary/20 bg-card p-5">
            <h2 className="text-base font-medium">Gene neighbourhoods</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              A neighbourhood is the stretch of sequence <span className="font-medium text-foreground">10 kb either
              side</span> of an mcr gene. The same window is used everywhere the neighbourhood is measured, so a locus
              means the same thing on the group pages, in the comparison figures and in the underlying analysis. It
              comfortably contains the composite transposon that carries mcr-1 and the context around it, which works
              out at a median of ten flanking genes per locus.
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Every record was found by the same search against the reference prototypes, so every one is an mcr
              candidate. What differs is how much the depositor said, and the label keeps that visible rather than
              flattening it: <span className="font-mono">mcr-1.1</span> is fully named,{" "}
              <span className="font-mono">mcr-1.?</span> gives the family with the subfamily unresolved,{" "}
              <span className="font-mono">mcr-?</span> is called mcr with no family named, and{" "}
              <span className="font-mono">mcr?</span> was never called mcr by its depositor at all. The dash marks the
              slot a family would occupy. Our own closest-reference call is reported beside the label and never inside
              it, so an inference is never shown as an annotation. The four states are 23,343, 4,024, 6 and 2,314
              records, and 97% of the candidates carry a gene neighbourhood, and the Annotation status filter selects any combination of them.
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Loci are compared by gene content rather than by gene names. Product text in GenBank is free text, not a
              controlled vocabulary, so the same gene appears as “IS26 family transposase” in one record and
              “transposase IS26” in another. Every flanking protein is therefore clustered by{" "}
              <span className="font-medium text-foreground">sequence</span> over 80% coverage, and each cluster is
              treated as one gene family. The grouping itself uses 50% identity; the drawings let you re-colour at 60,
              70, 80 or 90%, because how similar two genes must be to count as the same gene depends on what you are
              comparing. The grouping barely moves with that choice: across 30% to 90% identity the number of distinct
              arrangements stays between 7,556 and 7,797, while the number of gene families it is built from rises from
              6,922 to 9,502.
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Each locus then becomes the set of families around it, with the mcr gene itself excluded because it is
              present everywhere. Loci with identical sets are one{" "}
              <span className="font-medium text-foreground">arrangement</span>. Arrangements are compared by Jaccard
              index, the shared families over the total, and those agreeing on at least half of their content form one{" "}
              <span className="font-medium text-foreground">similarity group</span>. A group is therefore a recurring
              context, and its variants are the ways that context is rearranged and substituted.
            </p>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              One consequence is worth knowing when reading a group. The comparison treats a locus as an unordered set,
              so two loci carrying the same families in a different order or orientation count as the same
              arrangement. The per-group comparison figure is where that becomes visible, as crossing links between
              rows.
            </p>
          </section>
        </section>
      </div>
    </main>
  )
}
