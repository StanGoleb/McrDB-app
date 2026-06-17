"use client"

import * as React from "react"

type Sig = { families: Record<string, number>; count: number }
type UpsetData = {
  level: string
  minCds: number
  granularity: "family" | "subfamily"
  families: string[]
  signatures: Sig[]
  totalUnits: number
  unitLabel: string
  filtered: boolean
}

const BAR_H = 80
const BAR_AREA = 98
const ROW_H = 28
const COL_W = 30
const LABEL_W = 64

// copy-count -> colour (sequential, capped at 6+)
function copyColor(c: number): string {
  const scale = [
    "rgb(254,224,210)", "rgb(252,187,161)", "rgb(252,146,114)",
    "rgb(251,106,74)", "rgb(222,45,38)", "rgb(165,15,21)",
  ]
  return scale[Math.min(c, 6) - 1] || scale[0]
}

export default function FamilyUpset({ families = [], subfamilies = [] }: { families?: string[]; subfamilies?: string[] }) {
  const [level, setLevel] = React.useState<"assembly" | "contig">("assembly")
  const [data, setData] = React.useState<UpsetData | null>(null)
  const [loading, setLoading] = React.useState(false)

  const famKey = (families ?? []).join(",")
  const subKey = (subfamilies ?? []).join(",")

  React.useEffect(() => {
    let mounted = true
    setLoading(true)
    const p = new URLSearchParams({ level })
    if (famKey) p.set("family", famKey)
    if (subKey) p.set("subfamily", subKey)
    fetch(`/api/metadata/cooccurrence?${p.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: UpsetData) => { if (mounted) setData(d?.families ? d : null) })
      .catch(() => { if (mounted) setData(null) })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [level, famKey, subKey])

  const fams = data?.families ?? []
  const sigs = data?.signatures ?? []
  const maxCount = sigs.length ? sigs[0].count : 1

  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="text-sm text-muted-foreground">
          mcr {data?.granularity ?? "family"} combinations per {data?.unitLabel?.replace(/s$/, "") ?? "unit"}
          {data?.filtered ? <> containing the selected {data.granularity}</> : null}.
          {data && (
            <> Showing <span className="text-foreground font-medium">{sigs.length}</span> combinations
              across <span className="text-foreground font-medium">{data.totalUnits.toLocaleString()}</span> {data.unitLabel} with 2 or more mcr CDS.</>
          )}
        </div>
        <div className="inline-flex rounded-md border border-primary/30 overflow-hidden text-sm">
          {(["assembly", "contig"] as const).map((lv) => (
            <button key={lv} onClick={() => setLevel(lv)}
              className={`px-3 py-1 ${level === lv ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>
              {lv === "assembly" ? "Per assembly" : "Per contig"}
            </button>
          ))}
        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground py-6">Loading...</div>}

      {!loading && data && sigs.length > 0 && (
        <div className="flex">
          {/* left family labels */}
          <div style={{ width: LABEL_W }} className="shrink-0">
            <div style={{ height: BAR_AREA }} />
            {fams.map((f) => (
              <div key={f} style={{ height: ROW_H }} className="flex items-center justify-end pr-2 font-mono text-xs text-muted-foreground">{f}</div>
            ))}
          </div>

          {/* signature columns */}
          <div className="flex overflow-x-auto">
            {sigs.map((sig, si) => {
              const filled = fams.map((f, i) => ((sig.families[f] || 0) > 0 ? i : -1)).filter((i) => i >= 0)
              const minI = Math.min(...filled), maxI = Math.max(...filled)
              const barH = Math.max(2, Math.round((Math.sqrt(sig.count) / Math.sqrt(maxCount)) * BAR_H))
              return (
                <div key={si} style={{ width: COL_W }} className="shrink-0">
                  {/* bar */}
                  <div style={{ height: BAR_AREA }} className="flex flex-col items-center justify-end">
                    <div className="text-[9px] text-muted-foreground leading-none mb-0.5 tabular-nums">{sig.count.toLocaleString()}</div>
                    <div className="w-3 rounded-t bg-primary/70" style={{ height: barH }}
                      title={`${sig.count.toLocaleString()} ${data.unitLabel}`} />
                  </div>
                  {/* dots */}
                  {fams.map((f, i) => {
                    const c = sig.families[f] || 0
                    const inLine = filled.length > 1 && i >= minI && i <= maxI
                    return (
                      <div key={f} style={{ height: ROW_H }} className="relative flex items-center justify-center">
                        {inLine && (
                          <div className="absolute" style={{ left: "50%", top: 0, bottom: 0, width: 2, transform: "translateX(-50%)", background: "rgba(130,130,130,0.45)" }} />
                        )}
                        <div
                          title={c > 0 ? `${f} x${c} - ${sig.count.toLocaleString()} ${data.unitLabel}` : ""}
                          className="relative rounded-full flex items-center justify-center"
                          style={{
                            width: 16, height: 16,
                            background: c > 0 ? copyColor(c) : "transparent",
                            border: c > 0 ? "1px solid rgba(0,0,0,0.15)" : "1px solid var(--border)",
                            opacity: c > 0 ? 1 : 0.45,
                          }}
                        >
                          {c > 1 && (
                            <span className="text-[8px] font-bold leading-none" style={{ color: c >= 5 ? "white" : "rgb(120,20,20)" }}>{c}</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {!loading && data && sigs.length > 0 && (
        <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground flex-wrap">
          <span>Bar = number of {data.unitLabel} (sqrt-scaled). Dot colour = copies of that family:</span>
          {[1, 2, 3, 4, 5, 6].map((c) => (
            <span key={c} className="inline-flex items-center gap-1">
              <span className="rounded-full inline-block" style={{ width: 12, height: 12, background: copyColor(c), border: "1px solid rgba(0,0,0,0.15)" }} />
              {c === 6 ? "6+" : c}
            </span>
          ))}
        </div>
      )}

      {!loading && (!data || sigs.length === 0) && (
        <div className="text-sm text-muted-foreground py-6">No multi-CDS combinations.</div>
      )}
    </div>
  )
}
