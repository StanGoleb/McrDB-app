import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { getOverview } from '@/lib/server/overview'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json(getOverview())
  } catch (err: any) {
    return serverError('metadata/overview', err)
  }
}
