import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getDb } from './db'

// In-app protein sequence search against the curated mcr proteins, backed by
// MMseqs2. The target set is tiny (~30k sequences, <=603 aa), so a single query
// is sub-second. The real risk is many concurrent alignments, so every job runs
// through a serialized chain (one mmseqs process at a time) with a hard timeout.

const WORK = path.join(os.tmpdir(), 'mcrdb-mmseqs')
const TARGET_DB = path.join(WORK, 'targetDB')
const TARGET_FASTA = path.join(WORK, 'targets.fasta')
// Written only after createdb succeeds: a pod killed mid-build leaves a partial
// targetDB in the emptyDir, which must be rebuilt rather than searched.
const TARGET_DONE = path.join(WORK, 'targetDB.done')

export const MAX_QUERY_LEN = 5000

// Serialize: only one mmseqs job runs at a time; a burst queues instead of
// spawning parallel subprocesses. The queue itself is bounded, so a flood of
// searches is refused up front instead of piling up minutes of waiting work.
export const MAX_PENDING = 6
let pending = 0
let chain: Promise<unknown> = Promise.resolve()

export class SearchBusyError extends Error {}

function serialize<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (pending >= MAX_PENDING) return Promise.reject(new SearchBusyError('sequence search is busy'))
  pending++
  // A client that disconnected while queued has nobody waiting for its result.
  const job = () => {
    if (signal?.aborted) return Promise.reject(new Error('search cancelled'))
    return fn()
  }
  const run = chain.then(job, job).finally(() => { pending-- })
  chain = run.catch(() => {})
  return run as Promise<T>
}

function run(args: string[], timeoutMs: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    // easy-search is a driver that starts further mmseqs processes, so it runs
    // in its own process group and the whole group is killed on timeout/abort.
    const p = spawn('mmseqs', args, { stdio: ['ignore', 'ignore', 'pipe'], detached: true })
    let err = ''
    p.stderr.on('data', (d) => { if (err.length < 4000) err += d.toString() })
    const kill = () => {
      try { if (p.pid) process.kill(-p.pid, 'SIGKILL') } catch { p.kill('SIGKILL') }
    }
    const onAbort = () => { kill(); reject(new Error('search cancelled')) }
    signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => { kill(); reject(new Error('mmseqs timed out')) }, timeoutMs)
    p.on('error', (e) => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); reject(e) })
    p.on('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (code === 0) resolve()
      else reject(new Error(`mmseqs ${args[0]} failed (exit ${code}): ${err.slice(-400)}`))
    })
  })
}

// Build the target DB once (lazily), extracting sequences from proteins.sqlite.
let targetReady: Promise<void> | null = null
function ensureTarget(): Promise<void> {
  if (targetReady) return targetReady
  targetReady = (async () => {
    if (fs.existsSync(TARGET_DONE)) return
    fs.rmSync(WORK, { recursive: true, force: true })
    fs.mkdirSync(WORK, { recursive: true })
    const db = getDb('proteins')
    const rows = db
      .prepare("SELECT mcrdb_id AS id, src_protein_sequence AS seq FROM proteins WHERE src_protein_sequence IS NOT NULL AND src_protein_sequence != ''")
      .all() as { id: string; seq: string }[]
    const out = fs.createWriteStream(TARGET_FASTA)
    for (const r of rows) {
      const s = String(r.seq).replace(/\s+/g, '')
      if (s) out.write(`>${r.id}\n${s}\n`)
    }
    await new Promise<void>((res) => out.end(res))
    await run(['createdb', TARGET_FASTA, TARGET_DB], 180000)
    fs.writeFileSync(TARGET_DONE, '')
  })().catch((e) => { targetReady = null; throw e })
  return targetReady
}

export type SeqHit = {
  target: string
  pident: number
  alnlen: number
  evalue: number
  bits: number
  qcov: number
  tcov: number
}

// mmseqs reports pident / qcov / tcov as 0..1 fractions; expose as percentages.
function pct(v: number) {
  return Number.isFinite(v) ? (v <= 1 ? v * 100 : v) : 0
}

export function searchProtein(cleanSeq: string, signal?: AbortSignal): Promise<SeqHit[]> {
  return serialize(async () => {
    await ensureTarget()
    const jobDir = fs.mkdtempSync(path.join(WORK, 'q-'))
    try {
      const qf = path.join(jobDir, 'q.fasta')
      const res = path.join(jobDir, 'res.m8')
      fs.writeFileSync(qf, `>query\n${cleanSeq}\n`)
      await run([
        'easy-search', qf, TARGET_DB, res, path.join(jobDir, 'tmp'),
        '--threads', '4', '-s', '5.7', '--max-seqs', '50', '-v', '1',
        '--format-output', 'target,pident,alnlen,evalue,bits,qcov,tcov',
      ], 60000, signal)
      const text = fs.existsSync(res) ? fs.readFileSync(res, 'utf8') : ''
      const hits: SeqHit[] = []
      for (const line of text.split('\n')) {
        if (!line.trim()) continue
        const [target, pident, alnlen, evalue, bits, qcov, tcov] = line.split('\t')
        hits.push({
          target,
          pident: pct(Number(pident)),
          alnlen: Number(alnlen),
          evalue: Number(evalue),
          bits: Number(bits),
          qcov: pct(Number(qcov)),
          tcov: pct(Number(tcov)),
        })
      }
      // best hits first
      hits.sort((a, b) => b.bits - a.bits)
      return hits
    } finally {
      fs.rmSync(jobDir, { recursive: true, force: true })
    }
  }, signal)
}
