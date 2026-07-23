import Link from "next/link"
import MapWrapper from "@/app/components/MapWrapper"
import McrTilesWrapper from "@/app/components/McrTilesWrapper"
import HomologyMatrix from "@/app/components/HomologyMatrix"
import ErrorBoundary from "@/app/components/ErrorBoundary"

export default function Home() {
  return (
    <main className="text-center">
      <h1 className="text-3xl font-bold">Welcome to MCRDb</h1>
      <ErrorBoundary label="mapa">
        <MapWrapper />
      </ErrorBoundary>
      <ErrorBoundary label="kafelki rodzin">
        <McrTilesWrapper />
      </ErrorBoundary>

      <section className="mx-auto mt-10 w-full max-w-3xl px-4 pb-12">
        <h2 className="mb-1 text-xl font-semibold">Comparative analysis</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Pairwise amino-acid identity between the mcr reference prototypes, from the all-vs-116 MMseqs2 search.
          The family view reports the maximum divergence between families; the subfamily view resolves every reference pair.
        </p>
        <ErrorBoundary label="macierz podobieństwa">
          <HomologyMatrix />
        </ErrorBoundary>

        <p className="mt-6 text-sm text-muted-foreground">
          Gene neighbourhoods around mcr were grouped by flanking-gene content into recurring context types.{" "}
          <Link href="/neighborhoods" className="text-primary underline-offset-4 hover:underline">
            Browse the neighbourhood types
          </Link>{" "}
          to see how common each context is and which contigs share it.
        </p>
      </section>
    </main>
  )
}
