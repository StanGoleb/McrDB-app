'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import L from 'leaflet'
import chroma from 'chroma-js'
import 'leaflet/dist/leaflet.css'

export type TimelinePoint = { lat: number; lon: number; year: number; n: number }

type MapProps = {
  counts: Record<string, number>
  breakdown?: Record<string, Record<string, number>>
  breakdownBy?: 'family' | 'subfamily'
  showBreakdown?: boolean
  /** Fix the choropleth colour domain to this maximum (timeline mode), so the
   * scale stays comparable while cumulative counts grow year by year. */
  scaleMax?: number | null
  /** Sample points (BioSample lat_lon) for the timeline; drawn up to `year`. */
  points?: TimelinePoint[] | null
  year?: number | null
  /** Called with the map's country name when a country with records is clicked. */
  onCountryClick?: (name: string) => void
}

const DOT_BASE: L.CircleMarkerOptions = { stroke: false, fillColor: '#e11d48', fillOpacity: 0.4, interactive: true }
const DOT_NEW: L.CircleMarkerOptions = { stroke: true, color: '#ffffff', weight: 1, fillColor: '#e11d48', fillOpacity: 0.95, interactive: true }
const dotRadius = (n: number) => Math.min(10, 3 + Math.sqrt(n))

// Imperative dot layer: points are grouped into one LayerGroup per year, so a
// year step only adds/removes whole batches (and restyles the two batches whose
// "newest year" status changed) instead of re-rendering thousands of markers.
function TimelineDots({ points, year }: { points: TimelinePoint[]; year: number }) {
  const map = useMap()
  const groupsRef = useRef<Map<number, L.LayerGroup>>(new Map())
  const shownRef = useRef<Set<number>>(new Set())
  const prevNewestRef = useRef<number | null>(null)

  const byYear = useMemo(() => {
    const m = new Map<number, TimelinePoint[]>()
    for (const p of points) {
      const list = m.get(p.year)
      if (list) list.push(p)
      else m.set(p.year, [p])
    }
    return m
  }, [points])

  // (Re)build the per-year groups when the point set changes.
  useEffect(() => {
    for (const g of groupsRef.current.values()) g.remove()
    const groups = new Map<number, L.LayerGroup>()
    for (const [y, pts] of byYear) {
      const markers = pts.map((p) =>
        L.circleMarker([p.lat, p.lon], { ...DOT_BASE, radius: dotRadius(p.n) })
          .bindTooltip(`${y} · ${p.n.toLocaleString()} record${p.n === 1 ? '' : 's'}`, { className: 'leaflet-tooltip-own' })
      )
      groups.set(y, L.layerGroup(markers))
    }
    groupsRef.current = groups
    shownRef.current = new Set()
    prevNewestRef.current = null
    return () => { for (const g of groups.values()) g.remove() }
  }, [byYear, map])

  // Show groups up to the selected year; highlight the newest visible batch.
  useEffect(() => {
    const groups = groupsRef.current
    const shown = shownRef.current
    let newest: number | null = null
    for (const y of groups.keys()) if (y <= year && (newest == null || y > newest)) newest = y
    for (const [y, g] of groups) {
      const show = y <= year
      if (show && !shown.has(y)) { g.addTo(map); shown.add(y) }
      else if (!show && shown.has(y)) { g.remove(); shown.delete(y) }
    }
    const restyle = (y: number | null, opts: L.CircleMarkerOptions) => {
      if (y == null) return
      groups.get(y)?.eachLayer((l) => (l as L.CircleMarker).setStyle(opts))
    }
    if (prevNewestRef.current !== newest) {
      restyle(prevNewestRef.current, DOT_BASE)
      restyle(newest, DOT_NEW)
      prevNewestRef.current = newest
    }
  }, [byYear, year, map])

  return null
}

function getCountryKey(feature?: Feature): string | null {
  if (!feature?.properties) return null
  return feature.properties.ADMIN ?? feature.properties.name ?? null
}

export default function WorldMap({ counts, breakdown = {}, breakdownBy = 'family', showBreakdown = false, scaleMax = null, points = null, year = null, onCountryClick }: MapProps) {
  const geoJsonRef = useRef<L.GeoJSON<any>>(null)
  // The click handler is bound once per layer, so it reads the latest counts and
  // callback through refs (updated after render) rather than the values it closed over.
  const countsRef = useRef(counts)
  const clickRef = useRef(onCountryClick)
  useEffect(() => { countsRef.current = counts; clickRef.current = onCountryClick }, [counts, onCountryClick])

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
    scaleMax != null && scaleMax > 0
      ? chroma.scale(['#ffffcc', '#feb24c', '#f03b20']).domain([0, Math.log1p(scaleMax)])
      : logValues.length > 0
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
    if (onCountryClick && value > 0) html += `<br/><span style="opacity:.65">click to open these records</span>`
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
      click: function () {
        const n = key ? countsRef.current[key] ?? 0 : 0
        if (key && n > 0) clickRef.current?.(key)
      },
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
      <div className="w-full h-full max-w-5xl mx-auto flex items-center justify-center">
        <p className="text-lg">Loading map…</p>
      </div>
    )
  }

  return (
    <div className="w-full h-full max-w-5xl mx-auto">
      <MapContainer center={[5, 20]} zoom={2} minZoom={2} maxZoom={8} style={{ height: '100%', width: '100%' }} preferCanvas>
        {/*
          OpenStreetMap rather than a keyed provider. CartoDB's basemaps, which
          this used, began requiring an API key and now serve a tile with
          "API KEY REQUIRED" drawn across it, so the map broke without anything
          here changing. A basemap with no credential cannot be withdrawn that
          way. Attribution is required by the OSM licence and is not optional.
        */}
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          noWrap
        />
        <GeoJSON ref={geoJsonRef} data={countries} style={style} onEachFeature={onEachFeature} />
        {points && year != null && <TimelineDots points={points} year={year} />}
      </MapContainer>
    </div>
  )
}
