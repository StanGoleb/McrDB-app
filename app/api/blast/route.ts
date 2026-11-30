import { NextResponse } from 'next/server'
import { serverError } from '@/lib/server/errors'
import { readJsonBody, BodyTooLargeError, bodyTooLarge } from '@/lib/server/body'
import { getDb } from '@/lib/server/db'
import { searchProtein, MAX_QUERY_LEN, SearchBusyError } from '@/lib/server/mmseqs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

// Every letter is a legal amino-acid code (the 20 standard plus B/Z/X/J/U/O),
// so a character class cannot tell DNA from protein, classify by composition:
// a sequence that is almost entirely A/C/G/T/U/N is a nucleotide sequence.
const NUC_FRACTION_LIMIT = 0.9

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request, 64 * 1024)
    // Coercing whatever arrives would turn an array or an object into a string
    // that then passes the residue checks, so the type is required up front.
    const submitted = body?.sequence
    if (submitted !== undefined && submitted !== null && typeof submitted !== 'string') {
      return NextResponse.json({ error: 'Please paste the sequence as text.' }, { status: 400 })
    }
    const raw = (submitted ?? '').replace(/\r/g, '')
    // If FASTA, take the first record and drop its header line; then keep only
    // amino-acid letters (and *), so pasted headers / numbers / gaps are ignored.
    let seqText = raw
    if (raw.trimStart().startsWith('>')) {
      seqText = raw.trimStart().replace(/^>[^\n]*\n?/, '').split(/^>/m)[0]
    }
    const clean = seqText.replace(/[^A-Za-z*]/g, '').toUpperCase()

    if (clean.length < 10) return NextResponse.json({ error: 'Please paste a protein sequence (at least 10 residues).' }, { status: 400 })
    if (clean.length > MAX_QUERY_LEN) return NextResponse.json({ error: `Sequence too long (${clean.length} aa; max ${MAX_QUERY_LEN}).` }, { status: 400 })
    const residues = clean.replace(/\*/g, '')
    const nucCount = (residues.match(/[ACGTUN]/g) || []).length
    if (residues.length > 0 && nucCount / residues.length > NUC_FRACTION_LIMIT) {
      return NextResponse.json({ error: 'This looks like a nucleotide (DNA/RNA) sequence. Please paste a protein (amino-acid) sequence.' }, { status: 400 })
    }

    const hits = await searchProtein(clean.toUpperCase(), request.signal)

    // Enrich hits with record metadata for display / linking.
    const db = getDb('proteins')
    const meta = new Map<string, any>()
    const ids = hits.map((h) => h.target)
    if (ids.length) {
      const ph = ids.map(() => '?').join(',')
      const rows = db
        .prepare(`SELECT mcrdb_id, src_mcr_family, src_mcr_subfamily, mcrdb_closest_subfamily, src_organism FROM proteins WHERE mcrdb_id IN (${ph})`)
        .all(...ids)
      for (const r of rows as any[]) meta.set(r.mcrdb_id, r)
    }
    const items = hits.map((h) => ({ ...h, ...(meta.get(h.target) || {}) }))
    return NextResponse.json({ queryLength: clean.length, count: items.length, items })
  } catch (err: any) {
    if (err instanceof BodyTooLargeError) return bodyTooLarge()
    if (err instanceof SearchBusyError) {
      return NextResponse.json({ error: 'Sequence search is busy right now. Please try again in a minute.' }, { status: 503, headers: { 'retry-after': '30' } })
    }
    // The visitor left; nobody reads this response.
    if (request.signal.aborted) return new Response(null, { status: 499 })
    return serverError('blast', err)
  }
}
