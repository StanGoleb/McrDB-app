// app/components/MapWrapper.tsx
'use client'

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { Play, Pause } from 'lucide-react'
import { COUNTRY_NAME_MAP, rawCountriesFor } from '@/lib/api/countryNameMap'
import type { TimelinePoint } from './Map'

const WorldMap = dynamic(() => import('./Map'), { ssr: false })

type MapWrapperProps = {
  families?: string[] | null
  subfamilies?: string[] | null
  /** Receives the raw `src_country` values behind a clicked country. Without it
   * the wrapper opens the protein table filtered to that country (and to the
   * families/subfamilies it was given). */
  onCountryClick?: (countries: string[]) => void
}

type CountryBreakdown = { total: number; parts: Record<string, number> }
type MapPayload = { breakdownBy: 'family' | 'subfamily'; countries: Record<string, CountryBreakdown> }
type TimelinePayload = {
  years: { min: number | null; max: number | null }
  countries: Array<{ country: string; year: number; n: number }>
  points: TimelinePoint[]
}

const PLAY_MS = 400

function normalizeCountry(raw: string): string {
  return COUNTRY_NAME_MAP[raw] ?? raw
}

export default function MapWrapper({ families = null, subfamilies = null, onCountryClick }: MapWrapperProps) {
  const [mode, setMode] = useState<'total' | 'timeline'>('total')
  const router = useRouter()

  // total mode
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [breakdown, setBreakdown] = useState<Record<string, Record<string, number>>>({})
  const [breakdownBy, setBreakdownBy] = useState<'family' | 'subfamily'>('family')
  const [showBreakdown, setShowBreakdown] = useState(true)
  const [loading, setLoading] = useState(true)

  // timeline mode
  const [tl, setTl] = useState<TimelinePayload | null>(null)
  const [tlLoading, setTlLoading] = useState(false)
  const [year, setYear] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)

  const famKey = (families ?? []).join(',')
  const subKey = (subfamilies ?? []).join(',')

  const handleCountry = (name: string) => {
    const raw = rawCountriesFor(name)
    if (onCountryClick) { onCountryClick(raw); return }
    const p = new URLSearchParams()
    p.set('country', raw.join(','))
    if (famKey) p.set('family', famKey)
    if (subKey) p.set('subfamily', subKey)
    router.push(`/table?${p.toString()}`)
  }

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)

    const params = new URLSearchParams()
    params.set('scope', 'country')
    params.set('breakdown', '1')
    if (famKey) params.set('family', famKey)
    if (subKey) params.set('subfamily', subKey)

    fetch(`/api/metadata/map?${params.toString()}`, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((payload: MapPayload | null) => {
        if (controller.signal.aborted) return
        const c: Record<string, number> = {}
        const b: Record<string, Record<string, number>> = {}
        for (const [country, bd] of Object.entries(payload?.countries || {})) {
          const key = normalizeCountry(country)
          c[key] = (c[key] || 0) + (bd.total || 0)
          const dst = (b[key] = b[key] || {})
          for (const [part, n] of Object.entries(bd.parts || {})) dst[part] = (dst[part] || 0) + (n || 0)
        }
        setCounts(c)
        setBreakdown(b)
        setBreakdownBy(payload?.breakdownBy === 'subfamily' ? 'subfamily' : 'family')
        setLoading(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setCounts({}); setBreakdown({}); setLoading(false)
      })

    return () => controller.abort()
  }, [famKey, subKey])

  // Timeline data: fetched when the mode is first opened (and when filters change).
  useEffect(() => {
    if (mode !== 'timeline') return
    const controller = new AbortController()
    setTlLoading(true)
    setPlaying(false)

    const params = new URLSearchParams()
    params.set('timeline', '1')
    if (famKey) params.set('family', famKey)
    if (subKey) params.set('subfamily', subKey)

    fetch(`/api/metadata/map?${params.toString()}`, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((payload: TimelinePayload | null) => {
        if (controller.signal.aborted) return
        setTl(payload)
        setYear(payload?.years?.max ?? null)
        setTlLoading(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setTl(null); setTlLoading(false)
      })

    return () => controller.abort()
  }, [mode, famKey, subKey])

  // Cumulative per-year frames for the choropleth, plus running record totals.
  const frames = useMemo(() => {
    if (!tl || tl.years.min == null || tl.years.max == null) return null
    const perYear = new Map<number, Record<string, number>>()
    for (const r of tl.countries) {
      const c = normalizeCountry(r.country)
      let m = perYear.get(r.year)
      if (!m) { m = {}; perYear.set(r.year, m) }
      m[c] = (m[c] || 0) + r.n
    }
    const byYear = new Map<number, Record<string, number>>()
    const totals = new Map<number, number>()
    let running: Record<string, number> = {}
    let runningTotal = 0
    for (let y = tl.years.min; y <= tl.years.max; y++) {
      const add = perYear.get(y)
      if (add) {
        running = { ...running }
        for (const [c, n] of Object.entries(add)) { running[c] = (running[c] || 0) + n; runningTotal += n }
      }
      byYear.set(y, running)
      totals.set(y, runningTotal)
    }
    const finalMax = Math.max(0, ...Object.values(running))
    // Years in which anything new appears (countries or points), playback
    // steps through these, so long empty stretches don't stall the animation.
    const active = new Set<number>(perYear.keys())
    for (const p of tl.points) active.add(p.year)
    const activeYears = Array.from(active).sort((a, b) => a - b)
    return { byYear, totals, finalMax, activeYears }
  }, [tl])

  // Playback is derived state: it is effectively over once the year reaches the
  // last year with new data, so no effect ever has to call setPlaying itself.
  const lastActive = frames ? frames.activeYears[frames.activeYears.length - 1] ?? null : null
  const atEnd = year != null && lastActive != null && year >= lastActive
  const isPlaying = playing && !atEnd

  // Advance to the next year with new data while playing; the interval unmounts
  // by itself when isPlaying flips (pause, end of range, data reload).
  useEffect(() => {
    if (!isPlaying || !frames) return
    const years = frames.activeYears
    const t = setInterval(() => setYear((y) => {
      if (y == null) return y
      const next = years.find((ay) => ay > y)
      return next ?? y
    }), PLAY_MS)
    return () => clearInterval(t)
  }, [isPlaying, frames])

  const togglePlay = () => {
    if (!frames || !tl || tl.years.min == null) return
    if (isPlaying) { setPlaying(false); return }
    if (year == null || atEnd) setYear(frames.activeYears[0] ?? tl.years.min)
    setPlaying(true)
  }

  const timelineReady = mode === 'timeline' && tl && frames && tl.years.min != null && tl.years.max != null && year != null
  const modeBtn = (active: boolean) =>
    `h-8 px-3 text-sm border first:rounded-l last:rounded-r ${active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted'}`

  return (
    <div className="w-full max-w-4xl mx-auto my-4">
      <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
        <span className="inline-flex">
          <button type="button" className={modeBtn(mode === 'total')} onClick={() => setMode('total')}>Total</button>
          <button type="button" className={modeBtn(mode === 'timeline')} onClick={() => { setMode('timeline') }}>Timeline</button>
        </span>

        {mode === 'total' && (
          <label className="ml-auto flex items-center gap-2 cursor-pointer text-muted-foreground">
            <input type="checkbox" className="accent-primary size-4" checked={showBreakdown} onChange={(e) => setShowBreakdown(e.target.checked)} />
            {breakdownBy} breakdown on hover
          </label>
        )}

        {timelineReady && (
          <>
            <button
              type="button"
              onClick={togglePlay}
              title={isPlaying ? 'Pause' : 'Play'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-8 w-8 items-center justify-center rounded border bg-background hover:bg-muted"
            >
              {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
            </button>
            <input
              type="range"
              className="min-w-24 flex-1 accent-primary"
              min={tl!.years.min!}
              max={tl!.years.max!}
              value={year!}
              onChange={(e) => { setPlaying(false); setYear(Number(e.target.value)) }}
            />
            <span className="font-medium tabular-nums">≤ {year}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {(frames!.totals.get(year!) ?? 0).toLocaleString()} records
            </span>
          </>
        )}
      </div>

      <div className="h-[420px] md:h-[600px]">
        {mode === 'total' ? (
          loading ? (
            <div className="flex items-center justify-center h-full"><p className="text-lg">Loading map data...</p></div>
          ) : (
            <WorldMap counts={counts} breakdown={breakdown} breakdownBy={breakdownBy} showBreakdown={showBreakdown} onCountryClick={handleCountry} />
          )
        ) : tlLoading || !timelineReady ? (
          <div className="flex items-center justify-center h-full"><p className="text-lg">Loading timeline…</p></div>
        ) : (
          <WorldMap
            counts={frames!.byYear.get(year!) ?? {}}
            showBreakdown={false}
            scaleMax={frames!.finalMax}
            points={tl!.points}
            year={year}
            onCountryClick={handleCountry}
          />
        )}
      </div>

      {mode === 'timeline' && timelineReady && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Cumulative spread by collection year: countries shade as records accumulate; dots are exact BioSample
          coordinates (available for a subset of records), with the newest year highlighted. Drag the slider or press
          play.
        </p>
      )}
    </div>
  )
}
