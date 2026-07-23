'use client'

import * as React from 'react'

type Payload = {
  subfamilies: string[]
  subFamilyOf: string[]
  subMatrix: (number | null)[][]
  families: string[]
  famMatrix: (number | null)[][]
}

type Level = 'family' | 'subfamily'

// Sequential blue ramp (identity 30 -> 100 maps light -> dark). null = no
// detectable alignment, shown as a neutral cell.
const LOW = [205, 226, 251] // #cde2fb
const HIGH = [13, 54, 107] // #0d366b
function ramp(identity: number | null): string {
  if (identity === null || identity === undefined) return 'var(--nohit)'
  const t = Math.max(0, Math.min(1, (identity - 30) / 70))
  const c = LOW.map((lo, i) => Math.round(lo + (HIGH[i] - lo) * t))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}
function textOn(identity: number | null): string {
  if (identity === null || identity === undefined) return 'var(--muted-foreground)'
  const t = Math.max(0, Math.min(1, (identity - 30) / 70))
  return t > 0.55 ? '#ffffff' : '#0b0b0b'
}

export default function HomologyMatrix() {
  const [data, setData] = React.useState<Payload | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [level, setLevel] = React.useState<Level>('family')
  const [hover, setHover] = React.useState<{ i: number; j: number } | null>(null)

  React.useEffect(() => {
    let alive = true
    fetch('/api/homology-matrix', { cache: 'force-cache' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [])

  if (error) return <p className="text-sm text-muted-foreground">Matrix unavailable ({error}).</p>
  if (!data) return <p className="text-sm text-muted-foreground">Loading matrix…</p>

  const isFam = level === 'family'
  const labels = isFam ? data.families : data.subfamilies
  const matrix = isFam ? data.famMatrix : data.subMatrix
  const groupOf = isFam ? data.families : data.subFamilyOf
  const n = labels.length
  const cell = isFam ? 46 : 7
  const showNums = isFam

  // Group boundaries (for subfamily view: draw a separator when family changes).
  const boundary = (idx: number) => idx > 0 && groupOf[idx] !== groupOf[idx - 1]

  const hv = hover ? matrix[hover.i][hover.j] : null

  return (
    <div className="homology-matrix mx-auto w-full max-w-3xl text-left">
      <style>{`.homology-matrix{--nohit:#ececea}.dark .homology-matrix{--nohit:#2a2a28}`}</style>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="inline-flex overflow-hidden rounded border">
          {(['family', 'subfamily'] as Level[]).map((l) => (
            <button key={l} type="button" onClick={() => { setLevel(l); setHover(null) }}
              className={`px-3 py-1 text-xs ${level === l ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}>
              {l === 'family' ? 'Family' : 'Subfamily'}
            </button>
          ))}
        </div>
        {/* color scale */}
        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <span>30%</span>
          <span className="inline-block h-2 w-28 rounded" style={{ background: `linear-gradient(to right, ${ramp(30)}, ${ramp(65)}, ${ramp(100)})` }} />
          <span>100% identity</span>
        </div>
      </div>

      <div className="relative overflow-x-auto rounded border bg-card p-2">
        <div style={{ minWidth: isFam ? undefined : n * cell + 60 }}>
          <svg
            width={n * cell + (isFam ? 60 : 60)}
            height={n * cell + (isFam ? 24 : 24)}
            className="max-w-none"
            onMouseLeave={() => setHover(null)}
          >
            <g transform={`translate(${isFam ? 58 : 58}, ${isFam ? 20 : 20})`}>
              {/* cells */}
              {matrix.map((rowArr, i) =>
                rowArr.map((v, j) => {
                  const active = hover && (hover.i === i || hover.j === j)
                  return (
                    <rect
                      key={`${i}-${j}`}
                      x={j * cell}
                      y={i * cell}
                      width={cell - (isFam ? 2 : 0.5)}
                      height={cell - (isFam ? 2 : 0.5)}
                      rx={isFam ? 3 : 0}
                      fill={ramp(v)}
                      opacity={hover && !active ? 0.35 : 1}
                      onMouseEnter={() => setHover({ i, j })}
                    />
                  )
                }),
              )}
              {/* numbers (family view only) */}
              {showNums &&
                matrix.map((rowArr, i) =>
                  rowArr.map((v, j) => (
                    <text key={`t-${i}-${j}`} x={j * cell + (cell - 2) / 2} y={i * cell + (cell - 2) / 2}
                      textAnchor="middle" dominantBaseline="central" fontSize={10}
                      fill={textOn(v)} pointerEvents="none">
                      {v === null ? '' : Math.round(v)}
                    </text>
                  )),
                )}
              {/* family separators (subfamily view) */}
              {!isFam && labels.map((_, k) => (boundary(k) ? (
                <g key={`sep-${k}`}>
                  <line x1={k * cell} y1={0} x2={k * cell} y2={n * cell} className="stroke-border" strokeWidth={0.75} />
                  <line x1={0} y1={k * cell} x2={n * cell} y2={k * cell} className="stroke-border" strokeWidth={0.75} />
                </g>
              ) : null))}
            </g>

            {/* top labels */}
            {isFam
              ? labels.map((lab, j) => (
                  <text key={`ct-${j}`} x={58 + j * cell + (cell - 2) / 2} y={14} textAnchor="middle" fontSize={9} className="fill-muted-foreground">
                    {lab.replace('mcr-', '')}
                  </text>
                ))
              : data.families.map((f) => {
                  const first = groupOf.indexOf(f)
                  const count = groupOf.filter((g) => g === f).length
                  return (
                    <text key={`gt-${f}`} x={58 + (first + count / 2) * cell} y={14} textAnchor="middle" fontSize={9} className="fill-muted-foreground">
                      {f.replace('mcr-', '')}
                    </text>
                  )
                })}
            {/* left labels */}
            {isFam
              ? labels.map((lab, i) => (
                  <text key={`cl-${i}`} x={54} y={20 + i * cell + (cell - 2) / 2} textAnchor="end" dominantBaseline="central" fontSize={9} className="fill-muted-foreground">
                    {lab.replace('mcr-', '')}
                  </text>
                ))
              : data.families.map((f) => {
                  const first = groupOf.indexOf(f)
                  const count = groupOf.filter((g) => g === f).length
                  return (
                    <text key={`gl-${f}`} x={54} y={20 + (first + count / 2) * cell} textAnchor="end" dominantBaseline="central" fontSize={9} className="fill-muted-foreground">
                      {f.replace('mcr-', '')}
                    </text>
                  )
                })}
          </svg>
        </div>
      </div>

      {/* readout */}
      <div className="mt-2 min-h-[1.25rem] text-xs text-muted-foreground">
        {hover ? (
          <span>
            <span className="text-foreground">{labels[hover.i]}</span> vs <span className="text-foreground">{labels[hover.j]}</span>:{' '}
            {hv === null ? 'no detectable alignment' : <span className="text-foreground tabular-nums">{hv}% identity</span>}
          </span>
        ) : (
          <span>{isFam ? 'Cell = lowest identity between any two references of the pair of families (maximum divergence). Hover a cell.' : 'Cell = identity between the two subfamily reference prototypes. Hover a cell.'}</span>
        )}
      </div>
    </div>
  )
}
