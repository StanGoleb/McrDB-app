// app/components/MapWrapper.tsx
'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { COUNTRY_NAME_MAP } from '@/lib/api/countryNameMap'

const Map = dynamic(() => import('./Map'), { ssr: false })

type MapWrapperProps = {
  families?: string[] | null
  subfamilies?: string[] | null
}

type CountryBreakdown = { total: number; parts: Record<string, number> }
type MapPayload = { breakdownBy: 'family' | 'subfamily'; countries: Record<string, CountryBreakdown> }

function normalizeCountry(raw: string): string {
  return COUNTRY_NAME_MAP[raw] ?? raw
}

export default function MapWrapper({ families = null, subfamilies = null }: MapWrapperProps) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [breakdown, setBreakdown] = useState<Record<string, Record<string, number>>>({})
  const [breakdownBy, setBreakdownBy] = useState<'family' | 'subfamily'>('family')
  const [showBreakdown, setShowBreakdown] = useState(true)
  const [loading, setLoading] = useState(true)

  const famKey = (families ?? []).join(',')
  const subKey = (subfamilies ?? []).join(',')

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

  const wrapperHeight = 600

  return (
    <div className="w-full max-w-4xl mx-auto my-4">
      <div className="flex items-center justify-end gap-2 mb-2 text-sm text-muted-foreground">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="accent-primary size-4" checked={showBreakdown} onChange={(e) => setShowBreakdown(e.target.checked)} />
          {breakdownBy} breakdown on hover
        </label>
      </div>
      <div style={{ height: wrapperHeight }}>
        {loading ? (
          <div className="flex items-center justify-center h-full"><p className="text-lg">Loading map data...</p></div>
        ) : (
          <Map counts={counts} breakdown={breakdown} breakdownBy={breakdownBy} showBreakdown={showBreakdown} />
        )}
      </div>
    </div>
  )
}
