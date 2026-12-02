"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { parseSmartQuery, type Condition } from "@/lib/server/query"

// Fields offered in the builder (label -> field key). 'any' = all text fields.
const FIELDS: { key: string; label: string; kind: "text" | "exact" | "year" }[] = [
  { key: "any", label: "All fields", kind: "text" },
  { key: "organism", label: "Organism", kind: "text" },
  { key: "strain", label: "Strain", kind: "text" },
  { key: "genus", label: "Bacterial genus", kind: "exact" },
  { key: "species", label: "Bacterial species", kind: "exact" },
  { key: "host", label: "Host", kind: "text" },
  { key: "environment", label: "Environment", kind: "exact" },
  { key: "country", label: "Country", kind: "text" },
  { key: "family", label: "MCR family", kind: "text" },
  { key: "subfamily", label: "MCR subfamily", kind: "text" },
  { key: "product", label: "Product", kind: "text" },
  { key: "accession", label: "Accession", kind: "text" },
  { key: "year", label: "Collection year", kind: "year" },
]
const FIELD_KIND: Record<string, string> = Object.fromEntries(FIELDS.map((f) => [f.key, f.kind]))

type Row = { connector: "AND" | "OR"; negate: boolean; field: string; op: string; value: string; value2: string }

function emptyRow(): Row {
  return { connector: "AND", negate: false, field: "any", op: "contains", value: "", value2: "" }
}

function rowsToConditions(rows: Row[]): Condition[] {
  const out: Condition[] = []
  rows.forEach((r, i) => {
    const kind = FIELD_KIND[r.field]
    if (kind === "year") {
      if (r.op === "range") {
        if (!r.value && !r.value2) return
        out.push({ field: "year", op: "range", value: r.value, value2: r.value2, connector: i ? r.connector : undefined, negate: r.negate || undefined })
      } else {
        if (!r.value.trim()) return
        out.push({ field: "year", op: "is", value: r.value.trim(), connector: i ? r.connector : undefined, negate: r.negate || undefined })
      }
      return
    }
    if (!r.value.trim()) return
    const op = kind === "exact" ? "is" : r.op === "is" ? "is" : "contains"
    out.push({ field: r.field, op: op as any, value: r.value.trim(), connector: i ? r.connector : undefined, negate: r.negate || undefined })
  })
  return out
}

export default function SearchBuilder({ initialText = "", onRun, onClear, activeCount }: {
  initialText?: string
  onRun: (conditions: Condition[], label: string, line?: string) => void
  onClear: () => void
  activeCount: number | null
}) {
  const [text, setText] = React.useState(initialText)
  // The table hands in ?q= from the URL after mounting, and "" when cleared.
  React.useEffect(() => { setText(initialText) }, [initialText])
  const [advanced, setAdvanced] = React.useState(false)
  const [rows, setRows] = React.useState<Row[]>([emptyRow()])

  const runLine = () => {
    const conds = parseSmartQuery(text)
    onRun(conds, text.trim(), text.trim())
  }
  const runBuilder = () => {
    const conds = rowsToConditions(rows)
    // human label for the active-search chip
    const label = rows.filter((r) => r.value.trim() || r.value2.trim())
      .map((r) => `${r.field}:${r.value}${r.value2 ? "-" + r.value2 : ""}`).join(" · ")
    onRun(conds, label)
  }
  const clearAll = () => { setText(""); setRows([emptyRow()]); onClear() }

  return (
    <div className="w-full bg-card rounded border border-primary/20 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") runLine() }}
          placeholder='Search - e.g.  organism:coli AND NOT host:pig   (or  [Organism] Escherichia coli)'
          className="h-9 px-3 rounded border bg-background text-sm flex-1"
        />
        <Button size="sm" onClick={runLine}>Search</Button>
        <Button size="sm" variant="outline" className="dark:bg-slate-700 dark:text-slate-200" onClick={() => setAdvanced((v) => !v)}>
          {advanced ? "Hide query builder" : "Query builder"}
        </Button>
        {activeCount != null ? (
          <button onClick={clearAll} className="text-xs px-2 py-1 rounded border hover:bg-accent" title="Clear search">
            {activeCount.toLocaleString()} matches ✕
          </button>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        Tag a field with <span className="font-mono">[Field]</span> or <span className="font-mono">field:value</span> (organism, strain,
        host, environment, country, family, subfamily, product, accession, year). Untagged words search all fields, and an MCRDB id or any protein, nucleotide or assembly accession (with or without its version) finds its record.
        Combine terms with <span className="font-mono">AND</span> / <span className="font-mono">OR</span> /
        <span className="font-mono"> NOT</span> (e.g. <span className="font-mono">coli AND NOT host:pig</span>).
      </p>

      {advanced && (
        <div className="rounded border border-border p-2 space-y-2">
          <p className="text-xs text-muted-foreground">
            Build the same query by picking fields and values, no syntax needed. Choose a field, a condition and a
            value, add NOT to exclude, and combine rows with AND / OR.
          </p>
          {rows.map((r, i) => {
            const kind = FIELD_KIND[r.field]
            return (
              <div key={i} className="flex flex-wrap items-center gap-2">
                {i === 0 ? (
                  <span className="text-xs text-muted-foreground w-14">Where</span>
                ) : (
                  <select value={r.connector} onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, connector: e.target.value as any } : x))}
                    className="h-9 w-14 rounded border bg-background text-sm">
                    <option value="AND">AND</option>
                    <option value="OR">OR</option>
                  </select>
                )}
                <select value={r.field} onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, field: e.target.value } : x))}
                  className="h-9 rounded border bg-background text-sm">
                  {FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => setRows((rs) => rs.map((x, j) => j === i ? { ...x, negate: !x.negate } : x))}
                  title="Negate this condition (NOT)"
                  className={`h-9 px-2 rounded border text-sm ${r.negate ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40' : 'bg-background text-muted-foreground'}`}
                >
                  NOT
                </button>
                {kind === "year" ? (
                  <select value={r.op} onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, op: e.target.value } : x))}
                    className="h-9 rounded border bg-background text-sm">
                    <option value="range">between</option>
                    <option value="is">is</option>
                  </select>
                ) : kind === "text" ? (
                  <select value={r.op} onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, op: e.target.value } : x))}
                    className="h-9 rounded border bg-background text-sm">
                    <option value="contains">contains</option>
                    <option value="is">is</option>
                  </select>
                ) : (
                  <span className="text-xs text-muted-foreground">is</span>
                )}
                <input value={r.value} onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, value: e.target.value } : x))}
                  placeholder={kind === "year" ? "year" : "value"} className="h-9 px-2 rounded border bg-background text-sm flex-1 min-w-32" />
                {kind === "year" && r.op === "range" && (
                  <input value={r.value2} onChange={(e) => setRows((rs) => rs.map((x, j) => j === i ? { ...x, value2: e.target.value } : x))}
                    placeholder="to year" className="h-9 px-2 rounded border bg-background text-sm w-24" />
                )}
                <button onClick={() => setRows((rs) => rs.length > 1 ? rs.filter((_, j) => j !== i) : rs)} className="text-xs px-2 py-1 rounded border hover:bg-accent" title="Remove">−</button>
              </div>
            )
          })}
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="dark:bg-slate-700 dark:text-slate-200" onClick={() => setRows((rs) => [...rs, emptyRow()])}>+ Add condition</Button>
            <Button size="sm" onClick={runBuilder}>Run query</Button>
            <Button size="sm" variant="outline" className="dark:bg-slate-700 dark:text-slate-200" onClick={clearAll}>Clear</Button>
          </div>
        </div>
      )}
    </div>
  )
}
