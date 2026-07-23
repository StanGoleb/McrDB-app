import { NextResponse } from 'next/server'
import fs from 'node:fs'
import path from 'node:path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Serve the real clinker comparison figure (self-contained HTML) for a
// neighbourhood similarity group. Files live on the read-only data volume, not
// baked into the image.
const DIR = path.join(process.env.MCRDB_DATA_DIR || '/data', 'clinker_groups')

export async function GET(_request: Request, context: any) {
  const params = await context?.params
  const g = String(params?.group ?? '')
  if (!/^\d+$/.test(g)) return new NextResponse('Bad group id.', { status: 400 })
  try {
    const html = fs.readFileSync(path.join(DIR, `g${g}.html`), 'utf8')
    return new NextResponse(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  } catch {
    return new NextResponse('No clinker comparison figure for this neighbourhood group.', { status: 404 })
  }
}
