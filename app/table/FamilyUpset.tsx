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

const BAR_H = 110       // top intersection-bar height
const BAR_AREA = 134    // top area (bar + count label)
const ROW_H = 34
const COL_W = 36
const LABEL_W = 76
const RIGHT_W = 150     // right set-size area width
const RIGHT_BAR_W = 96  // max horizontal bar length
const DOT = 20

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
  // A failed request must not be drawn as an empty result: on this panel that
  // would read as a finding about the data rather than about the request.
  const [failed, setFailed] = React.useState<string | null>(null)

  const famKey = (families ?? []).join(",")
  const subKey = (subfamilies ?? []).join(",")

  React.useEffect(() => {
    let mounted = true
    setLoading(true)
    const p = new URLSearchParams({ level })
    if (famKey) p.set("family", famKey)
    if (subKey) p.set("subfamily", subKey)
    fetch(`/api/metadata/cooccurrence?${p.toString()}`, { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(`cooccurrence ${r.status}`); return r.json() })
      .then((d: UpsetData) => { if (mounted) { setFailed(null); setData(d?.families ? d : null) } })
      .catch((e) => { if (mounted) { setData(null); setFailed(String(e?.message || e)) } })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [level, famKey, subKey])

  const fams = data?.families ?? []
  const sigs = data?.signatures ?? []
  const maxCount = sigs.length ? sigs[0].count : 1

  // set sizes = total units carrying each family/subfamily (sum across signatures)
  const setSize = React.useMemo(() => {
    const s: Record<string, number> = {}
    for (const f of fams) s[f] = 0
    for (const sig of sigs) for (const f of Object.keys(sig.families)) s[f] = (s[f] || 0) + sig.count
    return s
  }, [data])
  const maxSet = Math.max(1, ...Object.values(setSize))

  return (
    <div className="w-full max-w-5xl mx-auto">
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
          {/* left labels */}
          <div style={{ width: LABEL_W }} className="shrink-0">
            <div style={{ height: BAR_AREA }} className="flex items-end justify-end pb-1 pr-2 text-[10px] text-muted-foreground">intersection</div>
            {fams.map((f) => (
              <div key={f} style={{ height: ROW_H }} className="flex items-center justify-end pr-2 font-mono text-sm text-muted-foreground">{f}</div>
            ))}
          </div>

          {/* middle: scrollable signature columns */}
          <div className="flex-1 min-w-0 overflow-x-auto">
            <div className="flex">
              {sigs.map((sig, si) => {
                const filled = fams.map((f, i) => ((sig.families[f] || 0) > 0 ? i : -1)).filter((i) => i >= 0)
                const minI = Math.min(...filled), maxI = Math.max(...filled)
                const barH = Math.max(2, Math.round((Math.sqrt(sig.count) / Math.sqrt(maxCount)) * BAR_H))
                return (
                  <div key={si} style={{ width: COL_W }} className="shrink-0">
                    <div style={{ height: BAR_AREA }} className="flex flex-col items-center justify-end">
                      <div className="text-[10px] text-muted-foreground leading-none mb-0.5 tabular-nums">{sig.count.toLocaleString()}</div>
                      <div className="w-3.5 rounded-t bg-primary/70" style={{ height: barH }} title={`${sig.count.toLocaleString()} ${data.unitLabel}`} />
                    </div>
                    {fams.map((f, i) => {
                      const c = sig.families[f] || 0
                      const inLine = filled.length > 1 && i >= minI && i <= maxI
                      return (
                        <div key={f} style={{ height: ROW_H }} className="relative flex items-center justify-center">
                          {inLine && (
                            <div className="absolute" style={{ left: "50%", top: 0, bottom: 0, width: 2, transform: "translateX(-50%)", background: "rgba(130,130,130,0.45)" }} />
                          )}
                          <div title={c > 0 ? `${f} in this combination: ${c} cop${c === 1 ? "y" : "ies"} - ${sig.count.toLocaleString()} ${data.unitLabel}` : ""}
                            className="rounded-full"
                            style={{ width: DOT, height: DOT, background: c > 0 ? copyColor(c) : "transparent", border: c > 0 ? "1px solid rgba(0,0,0,0.15)" : "1px solid var(--border)", opacity: c > 0 ? 1 : 0.4 }} />

                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>

          {/* right: set-size bars (total occurrences per family) */}
          <div style={{ width: RIGHT_W }} className="shrink-0 pl-3">
            <div style={{ height: BAR_AREA }} className="flex items-end pb-1 text-[10px] text-muted-foreground">set size</div>
            {fams.map((f) => {
              const v = setSize[f] || 0
              const w = Math.max(2, Math.round((Math.sqrt(v) / Math.sqrt(maxSet)) * RIGHT_BAR_W))
              return (
                <div key={f} style={{ height: ROW_H }} className="flex items-center gap-1" title={`${f}: ${v.toLocaleString()} ${data.unitLabel}`}>
                  <div className="rounded-r bg-primary/70" style={{ width: w, height: 12 }} />
                  <span className="text-[10px] text-muted-foreground tabular-nums">{v.toLocaleString()}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {!loading && data && sigs.length > 0 && (
        <div className="flex items-center justify-center gap-3 mt-4 text-xs text-muted-foreground flex-wrap">
          <span>Top bar = {data.unitLabel} per combination; right bar = total {data.unitLabel} per {data.granularity} (both sqrt-scaled). Dot colour = copies:</span>
          {[1, 2, 3, 4, 5, 6].map((c) => (
            <span key={c} className="inline-flex items-center gap-1">
              <span className="rounded-full inline-block" style={{ width: 12, height: 12, background: copyColor(c), border: "1px solid rgba(0,0,0,0.15)" }} />
              {c === 6 ? "6+" : c}
            </span>
          ))}
        </div>
      )}

      {!loading && failed && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          The co-occurrence query failed, so this panel is not showing a result. {failed}
        </div>
      )}

      {!loading && !failed && (!data || sigs.length === 0) && (
        <div className="text-sm text-muted-foreground py-6">No multi-CDS combinations.</div>
      )}
    </div>
  )
}
