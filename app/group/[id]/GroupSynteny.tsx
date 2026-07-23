'use client'

import * as React from 'react'

import Link from 'next/link'

type Gene = { rel_start: number; rel_end: number; strand: number; cluster: string; product: string; is_mcr: number }
type Variant = { contig: string; assembly: string; size: number; variantIdx: number; genes: Gene[] }

const PALETTE = ['#2a78d6', '#1baf7a', '#eda100', '#eb6834', '#4a3aa7', '#008300', '#e87ba4', '#0891b2',
  '#9333ea', '#65a30d', '#0d9488', '#c026d3', '#b45309', '#1d4ed8', '#15803d', '#be123c']
const MCR_FILL = '#e11d48'
const NEUTRAL = '#cbd5e1'

const LABEL_W = 225
const PLOT_W = 1400          // wide on purpose: scroll instead of squeezing
const ROW_H = 48
const GENE_H = 20
const PAD = { top: 30, bottom: 12 }

export default function GroupSynteny({ variants, colorOf, groupId }: { variants: Variant[]; colorOf: (g: Gene) => string; groupId: string }) {
  const [hover, setHover] = React.useState<{ x: number; y: number; g: Gene } | null>(null)
  if (!variants.length) return null

  let lo = 0, hi = 0
  for (const v of variants) for (const g of v.genes) { if (g.rel_start < lo) lo = g.rel_start; if (g.rel_end > hi) hi = g.rel_end }
  const pad = Math.max(300, (hi - lo) * 0.02)
  lo -= pad; hi += pad
  const scale = PLOT_W / (hi - lo)
  const x = (rel: number) => LABEL_W + (rel - lo) * scale
  const zeroX = x(0)
  const width = LABEL_W + PLOT_W + 16
  const height = PAD.top + variants.length * ROW_H + PAD.bottom
  const barBp = (hi - lo) > 12000 ? 2000 : 1000

  function arrow(g: Gene, yMid: number) {
    const x0 = x(g.rel_start)
    const w = Math.max(4, x(g.rel_end) - x0)
    const top = yMid - GENE_H / 2, bot = yMid + GENE_H / 2
    const tip = Math.min(9, w)
    return g.strand >= 0
      ? `${x0},${top} ${x0 + w - tip},${top} ${x0 + w},${yMid} ${x0 + w - tip},${bot} ${x0},${bot}`
      : `${x0 + w},${top} ${x0 + tip},${top} ${x0},${yMid} ${x0 + tip},${bot} ${x0 + w},${bot}`
  }
  function label(g: Gene) {
    const w = x(g.rel_end) - x(g.rel_start)
    const max = Math.floor(w / 5.6)
    if (max < 4) return ''
    const p = g.is_mcr ? 'mcr' : g.product
    return p.length > max ? p.slice(0, max - 1) + '…' : p
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto rounded-lg border bg-card p-2">
        <svg width={width} height={height} className="max-w-none" onMouseLeave={() => setHover(null)}>
          <line x1={zeroX} y1={PAD.top - 10} x2={zeroX} y2={height - PAD.bottom} stroke={MCR_FILL} strokeOpacity={0.3} strokeWidth={2} />
          <text x={zeroX} y={14} textAnchor="middle" fontSize={11} fill={MCR_FILL}>mcr</text>
          <line x1={LABEL_W} y1={PAD.top - 14} x2={LABEL_W + barBp * scale} y2={PAD.top - 14} className="stroke-muted-foreground" strokeWidth={1} />
          <text x={LABEL_W} y={PAD.top - 18} fontSize={10} className="fill-muted-foreground">{barBp / 1000} kb</text>

          {variants.map((v, vi) => {
            const yMid = PAD.top + vi * ROW_H + GENE_H / 2 + 4
            return (
              <g key={v.contig}>
                <foreignObject x={2} y={yMid - ROW_H / 2 + 4} width={LABEL_W - 10} height={ROW_H}>
                  <div className="flex h-full flex-col justify-center leading-tight">
                    <span className="text-[11px] font-medium text-foreground">
                      Variant {v.variantIdx + 1}{' '}
                      <Link href={`/group/${groupId}/variant/${v.variantIdx}`} className="font-normal text-primary underline-offset-2 hover:underline">
                        ({v.size.toLocaleString()} contig{v.size === 1 ? '' : 's'})
                      </Link>
                    </span>
                    <span className="truncate text-[9px] text-muted-foreground" title={`${v.contig} (${v.assembly})`}>
                      drawn from{' '}
                      <Link href={`/genomes/${encodeURIComponent(v.assembly)}`} className="font-mono text-primary underline-offset-2 hover:underline">
                        {v.contig}
                      </Link>
                    </span>
                  </div>
                </foreignObject>
                <line x1={LABEL_W} y1={yMid} x2={LABEL_W + PLOT_W} y2={yMid} className="stroke-border" strokeWidth={1} />
                {v.genes.map((g, gi) => (
                  <g key={gi}>
                    <polygon points={arrow(g, yMid)} fill={colorOf(g)}
                      stroke={g.is_mcr ? '#881337' : 'rgba(0,0,0,0.2)'} strokeWidth={g.is_mcr ? 1.2 : 0.5}
                      onMouseEnter={() => setHover({ x: x((g.rel_start + g.rel_end) / 2), y: yMid, g })} />
                    <text x={x((g.rel_start + g.rel_end) / 2)} y={yMid + GENE_H / 2 + 12} textAnchor="middle"
                      fontSize={9.5} className="fill-foreground" pointerEvents="none">{label(g)}</text>
                  </g>
                ))}
              </g>
            )
          })}
        </svg>
      </div>

      {hover && (
        <div className="pointer-events-none absolute z-10 max-w-sm rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
             style={{ left: Math.min(hover.x, 900), top: hover.y + 30 }}>
          <div className="font-medium text-foreground">{hover.g.is_mcr ? 'mcr' : hover.g.product}</div>
          <div className="mt-0.5 text-muted-foreground tabular-nums">
            {hover.g.rel_start.toLocaleString()} to {hover.g.rel_end.toLocaleString()} bp from mcr · strand {hover.g.strand >= 0 ? '+' : '−'}
          </div>
        </div>
      )}
    </div>
  )
}
