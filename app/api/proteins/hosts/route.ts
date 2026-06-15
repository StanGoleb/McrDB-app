import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

export async function GET() {
  try {
    const db = getDb('proteins')
    const rows = db.prepare("SELECT DISTINCT host FROM proteins WHERE host IS NOT NULL ORDER BY host COLLATE NOCASE").all()

    const hosts = (rows || []).map((r: any) => r.host).filter(Boolean)
    return NextResponse.json(hosts)
  } catch (err: any) {
    console.error('proteins hosts error', err)
    return NextResponse.json([], { status: 500 })
  }
}
