"use client"

import * as React from "react"

type CoocData = {
  level: string
  families: string[]
  matrix: number[][]
  totalUnits: number
  coUnits: number
  unitLabel: string
}

export default function CooccurrenceHeatmap() {
  const [level, setLevel] = React.useState<"assembly" | "contig">("assembly")
  const [data, setData] = React.useState<CoocData | null>(null)
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    let mounted = true
    setLoading(true)
    fetch(`/api/metadata/cooccurrence?level=${level}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: CoocData) => { if (mounted) setData(d?.families ? d : null) })
      .catch(() => { if (mounted) setData(null) })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [level])

  const offMax = React.useMemo(() => {
    if (!data) return 0
    let m = 0
    for (let i = 0; i < data.matrix.length; i++)
      for (let j = 0; j < data.matrix.length; j++)
        if (i !== j) m = Math.max(m, data.matrix[i][j])
    return m
  }, [data])

  const fams = data?.families ?? []

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="text-sm text-muted-foreground">
          How often two mcr families occur together in the same {data?.unitLabel ?? "unit"}.
          {data && (
            <> <span className="text-foreground font-medium">{data.coUnits.toLocaleString()}</span> of{" "}
              {data.totalUnits.toLocaleString()} {data.unitLabel} carry 2 or more families.</>
          )}
        </div>
        <div className="inline-flex rounded-md border border-primary/30 overflow-hidden text-sm">
          {(["assembly", "contig"] as const).map((lv) => (
            <button
              key={lv}
              onClick={() => setLevel(lv)}
              className={`px-3 py-1 ${level === lv ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}
            >
              {lv === "assembly" ? "Per assembly" : "Per contig"}
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground py-6">Loading...</div>}

      {!loading && data && fams.length > 0 && (
        <div className="overflow-x-auto">
          <table className="border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-card" />
                {fams.map((f) => (
                  <th key={f} className="px-1 py-1 font-mono font-normal text-muted-foreground text-center align-bottom whitespace-nowrap">{f}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fams.map((rf, i) => (
                <tr key={rf}>
                  <th className="sticky left-0 bg-card pr-2 font-mono font-normal text-muted-foreground text-right whitespace-nowrap">{rf}</th>
                  {fams.map((cf, j) => {
                    const v = data.matrix[i][j]
                    const diag = i === j
                    const intensity = diag ? 0 : offMax > 0 && v > 0 ? 0.15 + 0.7 * (v / offMax) : 0
                    const bg = diag
                      ? "color-mix(in oklch, var(--muted) 70%, transparent)"
                      : v > 0
                        ? `color-mix(in oklch, var(--primary) ${Math.round(intensity * 100)}%, transparent)`
                        : "transparent"
                    const light = !diag && intensity > 0.5
                    const title = diag
                      ? `${rf}: ${v.toLocaleString()} ${data.unitLabel}`
                      : `${rf} & ${cf}: ${v.toLocaleString()} ${data.unitLabel}`
                    return (
                      <td
                        key={cf}
                        title={title}
                        className={`text-center tabular-nums w-10 h-9 border border-border/40 ${light ? "text-primary-foreground" : diag ? "text-muted-foreground" : "text-foreground"}`}
                        style={{ backgroundColor: bg }}
                      >
                        {v > 0 ? v.toLocaleString() : ""}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-xs text-muted-foreground mt-2">
            Diagonal (grey) = total {data.unitLabel} with that family. Coloured cells = co-occurrence count (hover for details).
          </div>
        </div>
      )}

      {!loading && (!data || fams.length === 0) && (
        <div className="text-sm text-muted-foreground py-6">No co-occurrence data.</div>
      )}
    </div>
  )
}
