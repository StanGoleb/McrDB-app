// app/components/MapWrapper.tsx
'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { COUNTRY_NAME_MAP } from '@/lib/api/countryNameMap'

const Map = dynamic(() => import('./Map'), { ssr: false })

type MapWrapperProps = {
  family?: string | null
  subfamily?: string | null
}

function normalizeCountry(raw: string): string {
  return COUNTRY_NAME_MAP[raw] ?? raw
}

export default function MapWrapper({ family = null, subfamily = null }: MapWrapperProps) {
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)

    const params = new URLSearchParams()
    params.set('scope', 'country')
    if (family) params.set('family', family)
    if (subfamily) params.set('subfamily', subfamily)

    fetch(`/api/metadata/map?${params.toString()}`, { cache: 'no-store', signal: controller.signal })
      .then(async (r) => (r.ok ? r.json() : {}))
      .then((raw: Record<string, number>) => {
        if (controller.signal.aborted) return
        const normalized: Record<string, number> = {}
        for (const [country, value] of Object.entries(raw || {})) {
          const key = normalizeCountry(country)
          normalized[key] = (normalized[key] || 0) + Number(value || 0)
        }
        setCounts(normalized)
        setLoading(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setCounts({})
        setLoading(false)
      })

    return () => controller.abort()
  }, [family, subfamily])

  // **Stała wysokość wrappera**, żeby rezerwować miejsce
  const wrapperHeight = 600 // px, dopasuj do potrzeb lub Tailwind np. h-[400px]

  return (
    <div className="w-full max-w-4xl mx-auto my-8" style={{ height: wrapperHeight }}>
      {loading ? (
        <div className="flex items-center justify-center h-full">
          <p className="text-lg">Loading map data...</p>
        </div>
      ) : (
        <Map counts={counts} />
      )}
    </div>
  )
}
