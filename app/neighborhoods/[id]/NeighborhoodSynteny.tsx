'use client'

import * as React from 'react'

type Gene = { start: number; end: number; strand: number; cluster: string; product: string; is_mcr: number }
type Track = { contig: string; assembly: string; genes: Gene[] }

const PALETTE = ['#2a78d6', '#1baf7a', '#eda100', '#eb6834', '#4a3aa7', '#008300', '#e87ba4', '#0891b2', '#9333ea', '#65a30d']
const MCR_FILL = '#e11d48'

const PLOT_W = 820
const GENE_H = 20
const PAD = { top: 30, left: 10, right: 10 }
const ROW_Y = PAD.top + 18
const LABEL_Y = ROW_Y + GENE_H / 2 + 14

// One representative arrangement of the neighbourhood (all members share the same
// flank content, so a single labelled diagram is the informative view).
export default function NeighborhoodSynteny({ tracks, clusterIndex }: { tracks: Track[]; clusterIndex: Record<string, number> }) {
  const [hover, setHover] = React.useState<{ x: number; g: Gene } | null>(null)

  const rep = tracks && tracks.length ? tracks[0] : null
  if (!rep || rep.genes.length === 0) {
    return <p className="text-sm text-muted-foreground">No layout available for this group.</p>
  }

  let lo = 0
  let hi = 0
  for (const g of rep.genes) { if (g.start < lo) lo = g.start; if (g.end > hi) hi = g.end }
  const pad = Math.max(200, (hi - lo) * 0.02)
  lo -= pad; hi += pad
  const scale = PLOT_W / (hi - lo)
  const x = (rel: number) => PAD.left + (rel - lo) * scale
  const zeroX = x(0)
  const width = PLOT_W + PAD.left + PAD.right
  const height = LABEL_Y + 26
  const barBp = (hi - lo) > 8000 ? 2000 : 1000

  function color(g: Gene) {
    if (g.is_mcr) return MCR_FILL
    const i = clusterIndex[g.cluster]
    return i == null ? '#94a3b8' : PALETTE[i % PALETTE.length]
  }
  function arrow(g: Gene) {
    const x0 = x(g.start)
    const w = Math.max(3, x(g.end) - x0)
    const top = ROW_Y - GENE_H / 2
    const bot = ROW_Y + GENE_H / 2
    const tip = Math.min(7, w)
    return g.strand >= 0
      ? `${x0},${top} ${x0 + w - tip},${top} ${x0 + w},${ROW_Y} ${x0 + w - tip},${bot} ${x0},${bot}`
      : `${x0 + w},${top} ${x0 + tip},${top} ${x0},${ROW_Y} ${x0 + tip},${bot} ${x0 + w},${bot}`
  }
  function label(g: Gene) {
    const w = x(g.end) - x(g.start)
    const max = Math.floor(w / 5.4)
    if (max < 4) return ''
    const p = g.is_mcr ? 'mcr' : g.product
    return p.length > max ? p.slice(0, max - 1) + '…' : p
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto rounded-lg border bg-card p-2">
        <svg width={width} height={height} className="max-w-none" onMouseLeave={() => setHover(null)}>
          <line x1={zeroX} y1={PAD.top - 6} x2={zeroX} y2={LABEL_Y + 2} stroke={MCR_FILL} strokeOpacity={0.3} strokeWidth={2} />
          <text x={zeroX} y={PAD.top - 10} textAnchor="middle" fontSize={10} fill={MCR_FILL}>mcr</text>
          {/* scale bar */}
          <line x1={PAD.left} y1={PAD.top} x2={PAD.left + barBp * scale} y2={PAD.top} className="stroke-muted-foreground" strokeWidth={1} />
          <text x={PAD.left} y={PAD.top - 3} fontSize={9} className="fill-muted-foreground">{barBp / 1000} kb</text>
          <line x1={PAD.left} y1={ROW_Y} x2={PAD.left + PLOT_W} y2={ROW_Y} className="stroke-border" strokeWidth={1} />

          {rep.genes.map((g, gi) => (
            <g key={gi}>
              <polygon
                points={arrow(g)}
                fill={color(g)}
                stroke={g.is_mcr ? '#881337' : 'rgba(0,0,0,0.18)'}
                strokeWidth={g.is_mcr ? 1 : 0.5}
                onMouseEnter={() => setHover({ x: x((g.start + g.end) / 2), g })}
              />
              <text x={x((g.start + g.end) / 2)} y={LABEL_Y} textAnchor="middle" fontSize={9} className="fill-foreground">
                {label(g)}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {hover && (
        <div className="pointer-events-none absolute z-10 max-w-xs rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
             style={{ left: Math.min(hover.x, width - 230), top: ROW_Y + 26 }}>
          <div className="font-medium text-foreground">{hover.g.is_mcr ? 'mcr' : hover.g.product}</div>
        </div>
      )}
    </div>
  )
}
