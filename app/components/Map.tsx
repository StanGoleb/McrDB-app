'use client'

import { useEffect, useState, useRef } from 'react'
import { MapContainer, TileLayer, GeoJSON } from 'react-leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import L from 'leaflet'
import chroma from 'chroma-js'
import 'leaflet/dist/leaflet.css'

import countriesData from '@/public/data/countries.json'
import { COUNTRY_NAME_MAP } from '@/lib/api/countryNameMap'

type MapProps = {
  counts: Record<string, number>
}

function getCountryKey(feature?: Feature): string | null {
  if (!feature?.properties) return null
  return feature.properties.ADMIN ?? feature.properties.name ?? null
}

function normalizeCountry(raw: string): string {
  return COUNTRY_NAME_MAP[raw] ?? raw
}

export default function Map({ counts }: MapProps) {
  const geoJsonRef = useRef<L.GeoJSON<any>>(null)

  const values = Object.values(counts)
  const logValues = values.map(v => Math.log1p(v))

  const colorScale =
    logValues.length > 0
      ? chroma
          .scale(['#ffffcc', '#feb24c', '#f03b20'])
          .domain([Math.min(...logValues), Math.max(...logValues)])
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

  const onEachFeature = (_: Feature, layer: L.Layer) => {
    if (!(layer instanceof L.Path)) return

    const feature = (layer as any).feature as Feature
    const key = getCountryKey(feature)
    const value = key ? counts[key] ?? 0 : 0

    layer.bindTooltip(
      `<strong>${key}</strong><br/>Count: ${value}`,
      { sticky: false, direction: 'auto', permanent: false, className: 'leaflet-tooltip-own' }
    )

    layer.on({
      mouseover: function (e) {
        layer.openTooltip(e.latlng)
        layer.setStyle({ weight: 2, fillOpacity: 1 })
      },
      mouseout: function () {
        layer.closeTooltip()
        layer.setStyle({ weight: 0.5, fillOpacity: 0.8 })
      },
    })
  }

  /**
   * Re-apply fill colours AND tooltips whenever counts change.
   * <GeoJSON style> is only evaluated when the layer mounts, so without an
   * explicit setStyle() the choropleth colours would stay frozen at their
   * initial values after a filter change.
   */
  useEffect(() => {
    if (!geoJsonRef.current) return

    geoJsonRef.current.setStyle(style)

    geoJsonRef.current.eachLayer(layer => {
      if (!(layer instanceof L.Path)) return

      const feature = (layer as any).feature as Feature
      const key = getCountryKey(feature)
      const value = key ? counts[key] ?? 0 : 0

      layer.unbindTooltip()
      layer.bindTooltip(
        `<strong>${key}</strong><br/>Count: ${value}`,
        { sticky: false, direction: 'auto', permanent: false, className: 'leaflet-tooltip-own' }
      )
    })
  }, [counts])

  return (
    <div className="w-full max-w-5xl mx-auto">
      <MapContainer
        center={[5,20]}
        zoom={2}
        minZoom={2}
        maxZoom={8}
        style={{ height: 600, width: '100%' }}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          noWrap
        />
        <GeoJSON
          ref={geoJsonRef}
          data={countriesData as FeatureCollection}
          style={style}
          onEachFeature={onEachFeature}
        />
      </MapContainer>
    </div>
  )
}
