'use client'

import { useEffect, useRef, useState } from 'react'
import { MapContainer, TileLayer, GeoJSON } from 'react-leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import L from 'leaflet'
import chroma from 'chroma-js'
import 'leaflet/dist/leaflet.css'

type MapProps = {
  counts: Record<string, number>
  breakdown?: Record<string, Record<string, number>>
  breakdownBy?: 'family' | 'subfamily'
  showBreakdown?: boolean
}

function getCountryKey(feature?: Feature): string | null {
  if (!feature?.properties) return null
  return feature.properties.ADMIN ?? feature.properties.name ?? null
}

export default function Map({ counts, breakdown = {}, breakdownBy = 'family', showBreakdown = false }: MapProps) {
  const geoJsonRef = useRef<L.GeoJSON<any>>(null)

  // The country geometry is ~14 MB, so it is fetched from public/ at runtime
  // (and browser-cached) instead of being compiled into the JS bundle.
  const [countries, setCountries] = useState<FeatureCollection | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/data/countries.json', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!controller.signal.aborted && d) setCountries(d as FeatureCollection) })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  const values = Object.values(counts)
  const logValues = values.map(v => Math.log1p(v))

  const colorScale =
    logValues.length > 0
      ? chroma.scale(['#ffffcc', '#feb24c', '#f03b20']).domain([Math.min(...logValues), Math.max(...logValues)])
      : chroma.scale(['#e0e0e0', '#e0e0e0']).domain([0, 1])

  const style = (feature?: Feature) => {
    const key = getCountryKey(feature)
    const value = key ? counts[key] ?? 0 : 0
    return {
      fillColor: value > 0 ? colorScale(Math.log1p(value)).css() : '#e0e0e0',
      weight: 0.5,
      color: '#999',
      fillOpacity: 0.8,
    }
  }

  function tooltipHtml(key: string | null, value: number): string {
    let html = `<strong>${key}</strong><br/>Total: ${value}`
    if (showBreakdown && key && value > 0) {
      const parts = breakdown[key]
      if (parts) {
        const entries = Object.entries(parts).filter(([k]) => k && k !== 'missing').sort((a, b) => b[1] - a[1]).slice(0, 10)
        const miss = parts['missing']
        if (entries.length) {
          html += `<br/><span style="opacity:.65">by ${breakdownBy}:</span>`
          for (const [k, n] of entries) html += `<br/>&nbsp;&nbsp;${k}: ${n}`
          if (miss) html += `<br/>&nbsp;&nbsp;<span style="opacity:.55">unassigned: ${miss}</span>`
        }
      }
    }
    return html
  }

  const onEachFeature = (_: Feature, layer: L.Layer) => {
    if (!(layer instanceof L.Path)) return
    const feature = (layer as any).feature as Feature
    const key = getCountryKey(feature)
    const value = key ? counts[key] ?? 0 : 0
    layer.bindTooltip(tooltipHtml(key, value), { sticky: false, direction: 'auto', permanent: false, className: 'leaflet-tooltip-own' })
    layer.on({
      mouseover: function (e) { layer.openTooltip((e as any).latlng); layer.setStyle({ weight: 2, fillOpacity: 1 }) },
      mouseout: function () { layer.closeTooltip(); layer.setStyle({ weight: 0.5, fillOpacity: 0.8 }) },
    })
  }

  // Re-apply fill colours AND tooltips whenever the data or hover mode changes.
  useEffect(() => {
    if (!geoJsonRef.current) return
    geoJsonRef.current.setStyle(style)
    geoJsonRef.current.eachLayer(layer => {
      if (!(layer instanceof L.Path)) return
      const feature = (layer as any).feature as Feature
      const key = getCountryKey(feature)
      const value = key ? counts[key] ?? 0 : 0
      layer.unbindTooltip()
      layer.bindTooltip(tooltipHtml(key, value), { sticky: false, direction: 'auto', permanent: false, className: 'leaflet-tooltip-own' })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts, breakdown, breakdownBy, showBreakdown])

  if (!countries) {
    return (
      <div className="w-full max-w-5xl mx-auto flex items-center justify-center" style={{ height: 600 }}>
        <p className="text-lg">Loading map…</p>
      </div>
    )
  }

  return (
    <div className="w-full max-w-5xl mx-auto">
      <MapContainer center={[5, 20]} zoom={2} minZoom={2} maxZoom={8} style={{ height: 600, width: '100%' }}>
        <TileLayer url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png" noWrap />
        <GeoJSON ref={geoJsonRef} data={countries} style={style} onEachFeature={onEachFeature} />
      </MapContainer>
    </div>
  )
}
