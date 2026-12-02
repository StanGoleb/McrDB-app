'use client'

import * as React from 'react'
import Link from 'next/link'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Hit = {
  target: string
  pident: number
  qcov: number
  tcov: number
  evalue: number
  bits: number
  alnlen: number
  src_mcr_family?: string | null
  src_mcr_subfamily?: string | null
  mcrdb_closest_subfamily?: string | null
  src_organism?: string | null
}

const EXAMPLE =
  'MMQHTSVWYRRSVSPFVLVASVAVFLTATANLTFFDKISQTYPIADNLGFVLTIAVVLFGAMLLITTLLSSYRYVLKPVLILLLIMGAVTSYFTDTYGTVYDTTMLQNALQTDQAETKDLLNAAFIMRIIGLGVLPSLLVAFVKVDYPTWGKGLMRRLGLIVASLALILLPVVAFSSHYASFFRVHKPLRSYVNPIMPIYSVGKLASIEYKKASAPKDTIYHAKDAVQATKPDMRKPRLVVFVVGETARADHVSFNGYERDTFPQLAKIDGVTNFSNVTSCGTSTAYSVPCMFSYLGADEYDVDTAKYQENVLDTLDRLGVSILWRDNNSDSKGVMDKLPKAQFADYKSATNNAICNTNPYNECRDVGMLVGLDDFVAANNGKDMLKMGNHGPAYFKRYDEKFAKFTPVCEGNELAKCEHQSLINAYDNALLATDDFIAQSIQWLQTHSNAYDVSMLYVSDHGESLGENGVYLHGMPNAFAPKEQRSVPAFFWTDKQTGITPMATDTVLTHDAITPTLLKLFDVTADKVKDRTAFIR'

function fmtPct(v: number) {
  return Number.isFinite(v) ? v.toFixed(1) : '-'
}
function fmtExp(v: number) {
  return Number.isFinite(v) ? v.toExponential(1) : '-'
}

export default function BlastPage() {
  const [seq, setSeq] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [hits, setHits] = React.useState<Hit[] | null>(null)
  const [queryLen, setQueryLen] = React.useState<number | null>(null)

  // Keep the last search in the tab's session so navigating into a hit and back
  // returns to the results instead of an empty form.
  const STORE = 'mcrdb_seqsearch'
  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORE)
      if (!raw) return
      const s = JSON.parse(raw)
      if (typeof s?.seq === 'string') setSeq(s.seq)
      if (Array.isArray(s?.hits)) setHits(s.hits)
      if (typeof s?.queryLen === 'number') setQueryLen(s.queryLen)
    } catch {}
  }, [])

  async function run() {
    setLoading(true)
    setError(null)
    setHits(null)
    setQueryLen(null)
    try {
      const r = await fetch('/api/blast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sequence: seq }),
      })
      const d = await r.json()
      if (!r.ok) { setError(d?.error || `HTTP ${r.status}`); return }
      const items = Array.isArray(d.items) ? d.items : []
      const qlen = typeof d.queryLength === 'number' ? d.queryLength : null
      setHits(items)
      setQueryLen(qlen)
      try { sessionStorage.setItem(STORE, JSON.stringify({ seq, hits: items, queryLen: qlen })) } catch {}
    } catch (e: any) {
      setError('Request failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="w-full mx-auto max-w-5xl px-4 py-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Sequence search</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Protein sequence (raw or FASTA), one query at a time. Aligned with MMseqs2.
        </p>
      </div>

      <div className="space-y-2">
        <textarea
          value={seq}
          onChange={(e) => setSeq(e.target.value)}
          spellCheck={false}
          placeholder="Paste a protein sequence here (amino acids; a leading FASTA header is ignored)."
          className="h-40 w-full resize-y rounded border bg-background p-3 font-mono text-xs"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={run}
            disabled={loading || seq.trim().length < 10}
            className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-40 disabled:pointer-events-none"
          >
            {loading ? 'Searching…' : 'Search'}
          </button>
          <button
            type="button"
            onClick={() => setSeq(EXAMPLE)}
            className="rounded border bg-background px-3 py-2 text-sm hover:bg-muted"
          >
            Load example (mcr-1.1)
          </button>
          {seq && (
            <button type="button" onClick={() => { setSeq(''); setHits(null); setError(null); try { sessionStorage.removeItem(STORE) } catch {} }} className="rounded border bg-background px-3 py-2 text-sm hover:bg-muted">
              Clear
            </button>
          )}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {seq.replace(/^>.*$/gm, '').replace(/[^A-Za-z*]/g, '').length} aa
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {hits && (
        <div className="space-y-2">
          <div className="text-sm text-muted-foreground">
            {hits.length > 0
              ? <>Top {hits.length} hit{hits.length === 1 ? '' : 's'}{queryLen ? ` for a ${queryLen} aa query` : ''}.
                  {/* mmseqs is run with --max-seqs 50 (lib/server/mmseqs.ts). */}
                  {hits.length >= 50 ? ' At most 50 hits are shown, so a common protein can match more records than are listed; open a hit and use "Show them in the table" for all records carrying it.' : ''}</>
              : 'No significant hits.'}
          </div>
          {hits.length > 0 && (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Record</TableHead>
                    <TableHead>Family</TableHead>
                    <TableHead>Subfamily</TableHead>
                    <TableHead>Organism</TableHead>
                    <TableHead className="text-right">id %</TableHead>
                    <TableHead className="text-right">qcov %</TableHead>
                    <TableHead className="text-right">tcov %</TableHead>
                    <TableHead className="text-right">e-value</TableHead>
                    <TableHead className="text-right">bits</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hits.map((h, i) => (
                    <TableRow key={h.target}>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">{i + 1}</TableCell>
                      <TableCell>
                        <Link className="text-primary underline-offset-4 hover:underline font-mono text-xs" href={`/proteins/${encodeURIComponent(h.target)}`}>
                          {h.target}
                        </Link>
                      </TableCell>
                      <TableCell className="text-sm">{h.src_mcr_family || '-'}</TableCell>
                      <TableCell className="text-sm">{h.src_mcr_subfamily || h.mcrdb_closest_subfamily || '-'}</TableCell>
                      <TableCell className="text-sm"><em>{h.src_organism || '-'}</em></TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(h.pident)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(h.qcov)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(h.tcov)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtExp(h.evalue)}</TableCell>
                      <TableCell className="text-right tabular-nums">{h.bits?.toFixed?.(0) ?? '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </main>
  )
}
