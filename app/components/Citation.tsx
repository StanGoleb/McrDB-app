import { ExternalLink } from "@/components/ui/external-link"

// The dataset as deposited on Zenodo. DATA_DOI is the release the site serves;
// the concept DOI always resolves to the newest release.
export const DATA_DOI = "10.5281/zenodo.24142582"
const CONCEPT_DOI = "10.5281/zenodo.22870199"
const CITATION = "Gołębiewski, S. (2026). MCRDB: mcr genes and their genetic context in public bacterial genomes (databases) [Data set]. Zenodo."

export default function Citation() {
  return (
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
      <p>If you use MCRDB, please cite the dataset release the site is built on:</p>
      <p className="rounded border border-border bg-background p-3 text-foreground select-all">
        {CITATION} https://doi.org/{DATA_DOI}
      </p>
      <p>
        That DOI names this exact release.{" "}
        <ExternalLink href={`https://doi.org/${CONCEPT_DOI}`}>doi.org/{CONCEPT_DOI}</ExternalLink>{" "}
        always points to the latest one. The code is at{" "}
        <ExternalLink href="https://github.com/StanGoleb/McrDB-app">StanGoleb/McrDB-app</ExternalLink> and{" "}
        <ExternalLink href="https://github.com/StanGoleb/McrDB-pipeline">StanGoleb/McrDB-pipeline</ExternalLink>.
      </p>
    </div>
  )
}
