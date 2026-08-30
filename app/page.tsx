import Link from "next/link"
import MapWrapper from "@/app/components/MapWrapper"
import McrTilesWrapper from "@/app/components/McrTilesWrapper"
import HomologyMatrix from "@/app/components/HomologyMatrix"
import ErrorBoundary from "@/app/components/ErrorBoundary"
import ResourceSummary from "@/app/components/ResourceSummary"

// The summary counts are read from the databases, which exist at run time and
// not during the image build, so this page is rendered per request. The counts
// themselves are computed once per process.
export const dynamic = 'force-dynamic'

export default function Home() {
  return (
    <main className="text-center">
      <h1 className="text-3xl font-bold">Welcome to MCRDb</h1>
      <ErrorBoundary label="map">
        <MapWrapper />
      </ErrorBoundary>
      <ErrorBoundary label="family tiles">
        <McrTilesWrapper />
      </ErrorBoundary>
      <ErrorBoundary label="resource summary">
        <ResourceSummary />
      </ErrorBoundary>

      <section className="mx-auto mt-10 w-full max-w-3xl px-4 pb-12">
        <h2 className="mb-1 text-xl font-semibold">Comparative analysis</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Pairwise amino-acid identity between the mcr reference prototypes, from the all-vs-116 MMseqs2 search.
          The family view reports the maximum divergence between families; the subfamily view resolves every reference pair.
        </p>
        <ErrorBoundary label="homology matrix">
          <HomologyMatrix />
        </ErrorBoundary>

        <p className="mt-6 text-sm text-muted-foreground">
          Gene neighbourhoods around mcr were grouped by flanking-gene content into recurring context types.{" "}
          <Link href="/neighborhoods" className="text-primary underline-offset-4 hover:underline">
            Browse the neighbourhood groups
          </Link>{" "}
          to see how common each context is and which contigs share it.
        </p>
      </section>
    </main>
  )
}
