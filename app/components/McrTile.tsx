'use client'

import Link from 'next/link'

type McrTileProps = {
  family: string
  count: number
  subfamilyCount: number
}

export default function McrTile({ family, count, subfamilyCount }: McrTileProps) {
  // "missing" is a catch-all bucket, not a real family, so a subfamily count is
  // meaningless there; every real family keeps its count (even when it is 1).
  const showSubfamilies = family !== 'missing'
  const subfamilyLabel = subfamilyCount === 1 ? 'subfamily' : 'subfamilies'

  return (
    <Link
      href={`/table?family=${family}`}
      className="block w-44 p-4 rounded-lg shadow-lg bg-secondary hover:bg-accent transition border border-primary/20"
    >
      <div className="text-xl font-bold">{family.toUpperCase()}</div>

      {showSubfamilies && (
        <div className="mt-2 text-sm text-muted-foreground">{subfamilyCount} {subfamilyLabel}</div>
      )}
      <div className="mt-2 text-sm text-muted-foreground">{count} proteins</div>
    </Link>
  )
}
