import { NextResponse } from 'next/server'
import matrix from '@/lib/data/homologyMatrix.json'

export const dynamic = 'force-static'

// Reference-vs-reference percent identity matrices (family and subfamily level),
// precomputed offline from the all-vs-116 MMseqs2 search. Static payload.
export async function GET() {
  return NextResponse.json(matrix)
}
