import CopyEmailButton from "./CopyEmailButton"

export default function ContactPage() {
  return (
    <main className="w-full mx-auto px-4 py-10 max-w-3xl">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Contact</h1>
        <p className="text-muted-foreground leading-relaxed">
          For questions, feedback, or contributions, please reach out using one of the options below.
        </p>
      </header>

      <section className="mt-8 grid gap-4">
        <div className="rounded-lg border border-primary/20 bg-card p-5">
          <h2 className="text-base font-medium">Maintainer</h2>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">GitHub</span>
              <a
                className="underline underline-offset-4 hover:text-foreground"
                href="https://github.com/StanGoleb"
                target="_blank"
                rel="noreferrer"
              >
                github.com/StanGoleb
              </a>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">Email</span>
              <div className="flex items-center gap-2">
                <span className="font-mono">stanislawgoleb@gmail.com</span>
                <CopyEmailButton />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-primary/20 bg-card p-5">
          <h2 className="text-base font-medium">What to include in a message</h2>
          <ul className="mt-3 list-disc pl-5 text-sm text-muted-foreground space-y-1">
            <li>The page/feature you were using (e.g. table filters, downloads, map).</li>
            <li>The filter settings or query parameters (family/subfamily, thresholds).</li>
            <li>Expected vs. actual behavior (screenshots help).</li>
            <li>If applicable: browser + OS version.</li>
          </ul>
        </div>
      </section>
    </main>
  )
}
