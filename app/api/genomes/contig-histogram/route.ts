import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getDb, escapeLike } from '@/lib/server/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Length distribution of the mcr-carrying contigs, split by geNomad class, over
// the same assembly filter (accession search + environment) as the genomes table
// so the chart tracks whatever the user has narrowed the list to. The unfiltered
// result is cached; filtered queries are computed on demand.

type Bin = { lo: number; hi: number; plasmid: number; chromosome: number; virus: number }
type Payload = {
  binsPerDex: number
  minLog: number
  maxLog: number
  bins: Bin[]
  totals: { plasmid: number; chromosome: number; virus: number }
}

const BINS_PER_DEX = 5

let cachedUnfiltered: Payload | null = null

function compute(q: string, environment: string): Payload {
  const db = getDb('genomes')
  const where: string[] = ['c.has_mcr=1', 'c.length IS NOT NULL', 'c.length > 0']
  const params: unknown[] = []
  if (q) { where.push(`a.assembly_id LIKE ? ESCAPE '\\'`); params.push(`%${escapeLike(q)}%`) }
  if (environment) { where.push('a.annotated_environment = ?'); params.push(environment) }
  // Left join, and only insist on the assembly row when a filter needs it.
  //
  // 2,245 mcr contigs have no assembly accession at all, so an inner join
  // dropped them and the chart summed 32,681 contigs where there are 34,926,
  // without saying it had left any out.
  if (q || environment) where.push('a.assembly_id IS NOT NULL')
  const rows = db
    .prepare(
      `SELECT c.length AS len, c.genomad_classification AS cls
       FROM contigs c LEFT JOIN assemblies a ON a.assembly_id = c.assembly_id
       WHERE ${where.join(' AND ')}`,
    )
    .all(...params) as { len: number; cls: string | null }[]

  let minLog = Infinity
  let maxLog = -Infinity
  for (const r of rows) {
    const l = Math.log10(r.len)
    if (l < minLog) minLog = l
    if (l > maxLog) maxLog = l
  }
  if (!Number.isFinite(minLog)) { minLog = 3; maxLog = 7 }
  minLog = Math.floor(minLog * BINS_PER_DEX) / BINS_PER_DEX
  maxLog = Math.ceil(maxLog * BINS_PER_DEX) / BINS_PER_DEX
  const nBins = Math.max(1, Math.round((maxLog - minLog) * BINS_PER_DEX))
  const step = (maxLog - minLog) / nBins

  const bins: Bin[] = Array.from({ length: nBins }, (_, i) => ({
    lo: minLog + i * step,
    hi: minLog + (i + 1) * step,
    plasmid: 0,
    chromosome: 0,
    virus: 0,
  }))
  const totals = { plasmid: 0, chromosome: 0, virus: 0 }

  for (const r of rows) {
    const l = Math.log10(r.len)
    let idx = Math.floor((l - minLog) / step)
    if (idx < 0) idx = 0
    if (idx >= nBins) idx = nBins - 1
    const b = bins[idx]
    if (r.cls === 'plasmid') { b.plasmid++; totals.plasmid++ }
    else if (r.cls === 'chromosome') { b.chromosome++; totals.chromosome++ }
    else if (r.cls === 'virus') { b.virus++; totals.virus++ }
  }

  return { binsPerDex: BINS_PER_DEX, minLog, maxLog, bins, totals }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim()
    const environment = (url.searchParams.get('environment') ?? '').trim()
    if (!q && !environment) {
      if (!cachedUnfiltered) cachedUnfiltered = compute('', '')
      return NextResponse.json(cachedUnfiltered)
    }
    return NextResponse.json(compute(q, environment))
  } catch (err: any) {
    return serverError('genomes/contig-histogram', err)
  }
}
