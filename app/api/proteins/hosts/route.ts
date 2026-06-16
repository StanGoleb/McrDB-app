import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

export async function GET() {
  try {
    const db = getDb('proteins')
    // normalized host facet (clean, consistent) — not the messy raw src_host
    const rows = db.prepare("SELECT DISTINCT mcrdb_host_common AS host FROM proteins WHERE mcrdb_host_common IS NOT NULL AND TRIM(mcrdb_host_common) <> '' ORDER BY mcrdb_host_common COLLATE NOCASE").all()

    const hosts = (rows || []).map((r: any) => r.host).filter(Boolean)
    return NextResponse.json(hosts)
  } catch (err: any) {
    console.error('proteins hosts error', err)
    return NextResponse.json([], { status: 500 })
  }
}
