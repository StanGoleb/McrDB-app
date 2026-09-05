import Link from 'next/link'
import { getOverview } from '@/lib/server/overview'

/**
 * What the resource holds, in numbers, on the landing page.
 *
 * Read straight from the databases at render time rather than fetched, so the
 * page arrives complete and the figures cannot drift from the data the rest of
 * the site serves. These are stat tiles, not charts: each number answers one
 * question and there is nothing to plot.
 */

const fmt = (n: number) => n.toLocaleString('en-US')

function Tile({ value, label, href }: { value: string; label: string; href?: string }) {
  const body = (
    <>
      <div className="text-2xl font-semibold text-foreground">{value}</div>
      <div className="mt-0.5 text-sm text-muted-foreground">{label}</div>
    </>
  )
  return href ? (
    <Link href={href} className="rounded-lg border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/40">
      {body}
    </Link>
  ) : (
    <div className="rounded-lg border border-border bg-card px-4 py-3 text-left">{body}</div>
  )
}

function Group({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mb-2 text-sm text-muted-foreground">{note}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{children}</div>
    </div>
  )
}

export default function ResourceSummary() {
  const { proteins, origin, genomes } = getOverview()

  return (
    <section className="mx-auto mt-10 w-full max-w-5xl px-4 text-left">
      <h2 className="text-xl font-semibold">What is in the database</h2>
      <p className="mt-1 mb-5 text-sm text-muted-foreground">
        Built by searching the mcr reference proteins against NCBI&rsquo;s non-redundant database, keeping every hit
        rather than only the ones already named mcr. Each is placed on its contig, with the genes around it.
      </p>

      <div className="space-y-5">
        <Group
          title="The proteins"
          note={`${fmt(proteins.records)} records over ${fmt(proteins.uniqueSequences)} distinct sequences, unevenly: the commonest accounts for ${fmt(proteins.commonest)} records while ${fmt(proteins.singletons)} sequences appear once.`}
        >
          <Tile value={fmt(proteins.records)} label="protein records" href="/table" />
          <Tile value={fmt(proteins.uniqueSequences)} label="distinct sequences" />
          <Tile value={fmt(proteins.families)} label="mcr families" />
          <Tile value={fmt(proteins.subfamilies)} label="mcr subfamilies" />
        </Group>

        <Group
          title="Where they come from"
          note={`Host taxonomy curated to genus and species, from ${fmt(origin.countries)} countries and the years ${origin.yearMin}-${origin.yearMax}.`}
        >
          <Tile value={fmt(origin.genera)} label="bacterial genera" href="/table" />
          <Tile value={fmt(origin.species)} label="bacterial species" />
          <Tile value={fmt(origin.countries)} label="countries" />
          <Tile value={`${origin.yearMin}-${origin.yearMax}`} label="collection years" />
        </Group>

        <Group
          title="Genomic context"
          note={`Every annotated gene within 10 kb either side of an mcr gene, with the arrangements that recur grouped together.`}
        >
          <Tile value={fmt(genomes.mcrContigs)} label="contigs carrying mcr" href="/genomes" />
          <Tile value={fmt(genomes.neighbourhoodGenes)} label="neighbouring genes" />
          <Tile value={fmt(genomes.groups)} label="neighbourhood groups" href="/neighborhoods" />
          <Tile value={fmt(genomes.sourceGenomes)} label="source genomes" />
        </Group>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        On those contigs sit {fmt(genomes.argCalls)} acquired resistance genes, {fmt(genomes.metalCalls)} metal-resistance
        genes and {fmt(genomes.islands)} genomic islands.{' '}
        <Link href="/docs" className="text-primary underline-offset-4 hover:underline">
          How the data was built
        </Link>{' '}
        lists every tool, version and threshold.
      </p>
    </section>
  )
}
