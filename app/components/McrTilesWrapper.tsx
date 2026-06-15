'use client'

import McrTile from './McrTile'
import { useEffect, useState } from 'react'

type Tile = {
  family: string
  count: number
  subfamilyCount: number
}

type MapCounts = {
  [family: string]: {
    count: number
    subfamilyCount: number
  }
}

function sortFamily(a: string, b: string) {
  if (a === 'missing') return 1
  if (b === 'missing') return -1

  const aNum = Number(a.replace('mcr-', ''))
  const bNum = Number(b.replace('mcr-', ''))
  if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) {
    return aNum - bNum
  }

  return a.localeCompare(b)
}

export default function McrTilesWrapper() {
  const [tiles, setTiles] = useState<Tile[]>([])

  useEffect(() => {
    const controller = new AbortController()

    fetch('/api/metadata/map?scope=family', { cache: 'no-store', signal: controller.signal })
      .then(async (r) => (r.ok ? r.json() : {}))
      .then((data: MapCounts) => {
        const tilesArray: Tile[] = Object.entries(data || {}).map(([family, stats]) => ({
          family,
          count: Number(stats?.count || 0),
          subfamilyCount: Number(stats?.subfamilyCount || 0),
        }))

        setTiles(tilesArray.sort((a, b) => sortFamily(a.family, b.family)))
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setTiles([])
      })

    return () => controller.abort()
  }, [])

  return (
    <div className="flex flex-wrap justify-center gap-4 mt-6">
      {tiles.map(tile => (
        <McrTile key={tile.family} family={tile.family} count={tile.count} subfamilyCount={tile.subfamilyCount} />
      ))}
    </div>
  )
}
