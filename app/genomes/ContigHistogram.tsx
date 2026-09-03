'use client'

import * as React from 'react'

type Bin = { lo: number; hi: number; plasmid: number; chromosome: number; virus: number }
type Payload = {
  minLog: number
  maxLog: number
  bins: Bin[]
  totals: { plasmid: number; chromosome: number; virus: number }
}

const SERIES = [
  { key: 'plasmid', label: 'Plasmid', varName: '--c-plasmid' },
  { key: 'chromosome', label: 'Chromosome', varName: '--c-chromosome' },
  { key: 'virus', label: 'Virus signal', varName: '--c-virus' },
] as const

// Internal coordinate system; the SVG scales to the container via viewBox.
const W = 760
const H = 320
const PAD = { top: 14, right: 14, bottom: 40, left: 48 }
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom
const GAP = 2 // surface gap between stacked fills

function fmtBp(bp: number) {
  if (bp >= 1e6) return (bp / 1e6).toFixed(bp >= 1e7 ? 0 : 1) + ' Mb'
  if (bp >= 1e3) return (bp / 1e3).toFixed(bp >= 1e4 ? 0 : 1) + ' kb'
  return Math.round(bp) + ' bp'
}

function niceMax(v: number) {
  if (v <= 0) return 1
  const mag = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * mag >= v) return m * mag
  return 10 * mag
}

// Top-rounded rectangle path (rounds only the two top corners).
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h)
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`
}

type Mode = 'count' | 'share'

export default function ContigHistogram({ query = '', environment = '' }: { query?: string; environment?: string }) {
  const [data, setData] = React.useState<Payload | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [hover, setHover] = React.useState<number | null>(null)
  const [mode, setMode] = React.useState<Mode>('count')

  React.useEffect(() => {
    let alive = true
    setData(null)
    setError(null)
    const p = new URLSearchParams()
    if (query) p.set('q', query)
    if (environment) p.set('environment', environment)
    const qs = p.toString()
    fetch(`/api/genomes/contig-histogram${qs ? `?${qs}` : ''}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (alive) { if (d?.error) setError(String(d.error)); else setData(d) } })
      .catch(() => { if (alive) setError('Failed to load.') })
    return () => { alive = false }
  }, [query, environment])

  const layout = React.useMemo(() => {
    if (!data) return null
    const n = data.bins.length
    const barSlot = PLOT_W / n
    const barW = Math.max(1, barSlot - 2)
    const yMax = niceMax(Math.max(1, ...data.bins.map((b) => b.plasmid + b.chromosome + b.virus)))
    const xForLog = (l: number) => PAD.left + ((l - data.minLog) / (data.maxLog - data.minLog)) * PLOT_W
    const ticks: number[] = []
    for (let l = Math.ceil(data.minLog); l <= Math.floor(data.maxLog); l++) ticks.push(l)
    return { n, barSlot, barW, yMax, xForLog, ticks }
  }, [data])

  if (error) return <p className="text-sm text-muted-foreground">Chart unavailable ({error}).</p>
  if (!data || !layout) return <p className="text-sm text-muted-foreground">Loading chart…</p>

  const { barSlot, barW, yMax, xForLog, ticks } = layout
  const grandTotal = data.totals.plasmid + data.totals.chromosome + data.totals.virus
  const baseline = PAD.top + PLOT_H

  // Y gridlines / labels differ by mode.
  const yGuides =
    mode === 'share'
      ? [0, 25, 50, 75, 100].map((p) => ({ y: baseline - (p / 100) * PLOT_H, label: p + '%' }))
      : [0, 1, 2, 3, 4].map((i) => {
          const v = Math.round((yMax / 4) * i)
          return { y: baseline - (v / yMax) * PLOT_H, label: v.toLocaleString() }
        })

  return (
    <div className="contig-hist w-full">
      <style>{`
        .contig-hist { --c-plasmid:#2a78d6; --c-chromosome:#008300; --c-virus:#e87ba4; }
        .dark .contig-hist { --c-plasmid:#3987e5; --c-chromosome:#008300; --c-virus:#d55181; }
      `}</style>

      {/* Legend + mode toggle */}
      <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[2px]" style={{ background: `var(${s.varName})` }} />
            <span className="text-foreground">{s.label}</span>
            <span className="text-muted-foreground tabular-nums">({(data.totals as any)[s.key].toLocaleString()})</span>
          </span>
        ))}
        <div className="ml-auto inline-flex overflow-hidden rounded border">
          {(['count', 'share'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 text-xs ${mode === m ? 'bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}
            >
              {m === 'count' ? 'Count' : 'Share'}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 'auto' }} role="img" aria-label="Contig length distribution by geNomad class">
          {/* Y gridlines + labels */}
          {yGuides.map((g, i) => (
            <g key={i}>
              <line x1={PAD.left} y1={g.y} x2={W - PAD.right} y2={g.y} className="stroke-border" strokeWidth={1} />
              <text x={PAD.left - 6} y={g.y} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground" fontSize={10}>
                {g.label}
              </text>
            </g>
          ))}

          {/* Bars (stacked, bottom-up) */}
          {data.bins.map((b, i) => {
            const x = PAD.left + i * barSlot + (barSlot - barW) / 2
            const binTotal = b.plasmid + b.chromosome + b.virus
            const unit = mode === 'share' ? (binTotal > 0 ? PLOT_H / binTotal : 0) : PLOT_H / yMax
            const stack = [
              { v: b.plasmid, varName: '--c-plasmid' },
              { v: b.chromosome, varName: '--c-chromosome' },
              { v: b.virus, varName: '--c-virus' },
            ].filter((s) => s.v > 0)
            let cursor = baseline
            const active = hover === i
            return (
              <g key={i} opacity={hover === null || active ? 1 : 0.5}
                 onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover((h) => (h === i ? null : h))}>
                <rect x={PAD.left + i * barSlot} y={PAD.top} width={barSlot} height={PLOT_H} fill="transparent" />
                {stack.map((s, si) => {
                  const h = s.v * unit
                  cursor -= h
                  const isTop = si === stack.length - 1
                  const shaved = Math.max(1, h - (h > GAP + 1 ? GAP : 0))
                  const y = cursor + (h - shaved)
                  return isTop ? (
                    <path key={si} d={topRounded(x, y, barW, shaved, 4)} style={{ fill: `var(${s.varName})` }} />
                  ) : (
                    <rect key={si} x={x} y={y} width={barW} height={shaved} style={{ fill: `var(${s.varName})` }} />
                  )
                })}
              </g>
            )
          })}

          {/* X axis */}
          <line x1={PAD.left} y1={baseline} x2={W - PAD.right} y2={baseline} className="stroke-border" strokeWidth={1} />
          {ticks.map((l) => (
            <g key={l}>
              <line x1={xForLog(l)} y1={baseline} x2={xForLog(l)} y2={baseline + 4} className="stroke-border" strokeWidth={1} />
              <text x={xForLog(l)} y={baseline + 16} textAnchor="middle" className="fill-muted-foreground" fontSize={10}>
                {fmtBp(Math.pow(10, l))}
              </text>
            </g>
          ))}
          <text x={PAD.left + PLOT_W / 2} y={H - 4} textAnchor="middle" className="fill-muted-foreground" fontSize={10}>
            Contig length (log scale)
          </text>
        </svg>

        {/* Tooltip */}
        {hover !== null && data.bins[hover] && (() => {
          const b = data.bins[hover]
          const total = b.plasmid + b.chromosome + b.virus
          const centerFrac = (PAD.left + hover * barSlot + barSlot / 2) / W
          const flip = centerFrac > 0.6
          return (
            <div
              className="pointer-events-none absolute z-10 rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
              style={{ left: `${centerFrac * 100}%`, top: 4, transform: `translateX(${flip ? '-100%' : '0'}) translateX(${flip ? '-8px' : '8px'})` }}
            >
              <div className="font-medium text-foreground">{fmtBp(Math.pow(10, b.lo))} to {fmtBp(Math.pow(10, b.hi))}</div>
              <div className="mt-1 space-y-0.5">
                {SERIES.map((s) => {
                  const v = (b as any)[s.key] as number
                  const pct = total > 0 ? (100 * v) / total : 0
                  return (
                    <div key={s.key} className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <span className="inline-block size-2 rounded-[2px]" style={{ background: `var(${s.varName})` }} />
                        {s.label}
                      </span>
                      <span className="tabular-nums text-foreground">{v.toLocaleString()} <span className="text-muted-foreground">({pct.toFixed(0)}%)</span></span>
                    </div>
                  )
                })}
                <div className="mt-0.5 flex items-center justify-between gap-3 border-t pt-0.5">
                  <span className="text-muted-foreground">Total</span>
                  <span className="tabular-nums text-foreground">{total.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )
        })()}
      </div>
      {/*
        geNomad's viral class is the one that cannot be read at face value, and
        the chart is where a reader meets it. Of the 259 contigs it puts there,
        180 carry a plasmid replicon type from MOB-suite -- 107 IncHI1B and 62
        IncY, the phage-plasmid -- and 45 more are under 20 kb, too short to
        call. None is the genome of a free virus. Saying "virus" without saying
        that is the misreading this note exists to stop.
      */}
      <p className="mt-2 text-xs text-muted-foreground">
        Classes are geNomad&rsquo;s. The viral class marks a phage-like signal rather than a free virus: most of those
        contigs are phage-plasmids or carry a plasmid replicon type, and the rest are too short to place.
      </p>
    </div>
  )
}
