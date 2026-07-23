'use client'

import * as React from 'react'
import Link from 'next/link'

type Gene = { start: number; end: number; strand: number; product: string; is_mcr: number }
type Track = { contig: string; assembly: string; shared: number; jaccard: number; isQuery: boolean; genes: Gene[] }

const PALETTE = ['#2a78d6', '#1baf7a', '#eda100', '#eb6834', '#4a3aa7', '#008300', '#e87ba4', '#0891b2', '#9333ea', '#65a30d', '#0d9488', '#c026d3']
const MCR_FILL = '#e11d48'
const OTHER = '#cbd5e1'

const LABEL_W = 210
const PLOT_W = 720
const LANE_H = 30
const GENE_H = 15
const PAD = { top: 26, bottom: 10 }

export default function SimilaritySynteny({ tracks, productIndex }: { tracks: Track[]; productIndex: Record<string, number> }) {
  const [hover, setHover] = React.useState<{ x: number; y: number; g: Gene } | null>(null)
  if (!tracks || tracks.length === 0) return null

  let lo = 0
  let hi = 0
  for (const t of tracks) for (const g of t.genes) { if (g.start < lo) lo = g.start; if (g.end > hi) hi = g.end }
  const padbp = Math.max(200, (hi - lo) * 0.02)
  lo -= padbp; hi += padbp
  const scale = PLOT_W / (hi - lo)
  const x = (rel: number) => LABEL_W + (rel - lo) * scale
  const zeroX = x(0)
  const width = LABEL_W + PLOT_W + 12
  const height = PAD.top + tracks.length * LANE_H + PAD.bottom
  const barBp = (hi - lo) > 8000 ? 2000 : 1000

  function color(g: Gene) {
    if (g.is_mcr) return MCR_FILL
    const i = productIndex[(g.product || '').trim().toLowerCase()]
    return i == null ? OTHER : PALETTE[i % PALETTE.length]
  }
  function arrow(g: Gene, yMid: number) {
    const x0 = x(g.start)
    const w = Math.max(3, x(g.end) - x0)
    const top = yMid - GENE_H / 2
    const bot = yMid + GENE_H / 2
    const tip = Math.min(6, w)
    return g.strand >= 0
      ? `${x0},${top} ${x0 + w - tip},${top} ${x0 + w},${yMid} ${x0 + w - tip},${bot} ${x0},${bot}`
      : `${x0 + w},${top} ${x0 + tip},${top} ${x0},${yMid} ${x0 + tip},${bot} ${x0 + w},${bot}`
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto rounded-lg border bg-card p-2">
        <svg width={width} height={height} className="max-w-none" onMouseLeave={() => setHover(null)}>
          <line x1={zeroX} y1={PAD.top - 8} x2={zeroX} y2={height - PAD.bottom} stroke={MCR_FILL} strokeOpacity={0.3} strokeWidth={2} />
          <text x={zeroX} y={12} textAnchor="middle" fontSize={10} fill={MCR_FILL}>mcr</text>
          <line x1={LABEL_W} y1={PAD.top - 12} x2={LABEL_W + barBp * scale} y2={PAD.top - 12} className="stroke-muted-foreground" strokeWidth={1} />
          <text x={LABEL_W} y={PAD.top - 15} fontSize={9} className="fill-muted-foreground">{barBp / 1000} kb</text>

          {tracks.map((t, ti) => {
            const yMid = PAD.top + ti * LANE_H + LANE_H / 2
            return (
              <g key={t.contig}>
                {t.isQuery && <rect x={0} y={yMid - LANE_H / 2} width={width} height={LANE_H} className="fill-primary/5" />}
                <foreignObject x={2} y={yMid - LANE_H / 2} width={LABEL_W - 8} height={LANE_H}>
                  <div className="flex h-full flex-col justify-center leading-tight">
                    <Link href={`/genomes/${encodeURIComponent(t.assembly)}`} className="truncate font-mono text-[10px] text-primary underline-offset-2 hover:underline" title={`${t.contig} (${t.assembly})`}>
                      {t.contig}
                    </Link>
                    <span className="text-[9px] text-muted-foreground">
                      {t.isQuery ? 'query contig' : `${t.shared} shared · ${Math.round(t.jaccard * 100)}% similar`}
                    </span>
                  </div>
                </foreignObject>
                <line x1={LABEL_W} y1={yMid} x2={LABEL_W + PLOT_W} y2={yMid} className="stroke-border" strokeWidth={1} />
                {t.genes.map((g, gi) => (
                  <polygon key={gi} points={arrow(g, yMid)} fill={color(g)}
                    stroke={g.is_mcr ? '#881337' : 'rgba(0,0,0,0.15)'} strokeWidth={g.is_mcr ? 1 : 0.4}
                    onMouseEnter={() => setHover({ x: x((g.start + g.end) / 2), y: yMid, g })} />
                ))}
              </g>
            )
          })}
        </svg>
      </div>

      {hover && (
        <div className="pointer-events-none absolute z-10 max-w-xs rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
             style={{ left: Math.min(hover.x, width - 230), top: hover.y + 26 }}>
          <div className="font-medium text-foreground">{hover.g.is_mcr ? 'mcr' : hover.g.product}</div>
        </div>
      )}
    </div>
  )
}
