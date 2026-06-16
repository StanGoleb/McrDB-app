import { NextResponse } from 'next/server'
import { getDb } from '@/lib/server/db'

function sortMcrLabel(a: string, b: string) {
  if (a === 'missing') return 1
  if (b === 'missing') return -1

  const aNum = Number(a.replace('mcr-', ''))
  const bNum = Number(b.replace('mcr-', ''))
  if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) {
    return aNum - bNum
  }

  return a.localeCompare(b)
}

export async function GET() {
  try {
    const db = getDb('proteins')

    const rows = db.prepare(
      `SELECT DISTINCT mcrdb_mcr_family AS family, mcrdb_mcr_subfamily AS subfamily
       FROM proteins
       WHERE mcrdb_mcr_family IS NOT NULL AND TRIM(mcrdb_mcr_family) <> ''
       ORDER BY family COLLATE NOCASE, subfamily COLLATE NOCASE`
    ).all() as Array<{ family: string; subfamily: string | null }>

    const familyMap = new Map<string, Set<string>>()
    for (const row of rows) {
      const family = String(row.family || '').trim()
      if (!family) continue

      const subfamily = row.subfamily != null ? String(row.subfamily).trim() : ''
      if (!familyMap.has(family)) familyMap.set(family, new Set<string>())
      if (subfamily) familyMap.get(family)!.add(subfamily)
    }

    const out: Record<string, string[]> = {}
    for (const family of Array.from(familyMap.keys()).sort(sortMcrLabel)) {
      out[family] = Array.from(familyMap.get(family) || []).sort((a, b) => a.localeCompare(b))
    }

    return NextResponse.json(out)
  } catch (err: any) {
    console.error('metadata filters error', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}